import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { pbkdf2Sync } from "node:crypto";
import { once } from "node:events";
import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const nextCli = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const port = 3400 + (process.pid % 1000);
const origin = `http://127.0.0.1:${port}`;
const adminEmail = "deployment-test@example.com";
const adminPassword = "Local-test-password-493!";
const passwordSalt = Buffer.alloc(16, 7);
const passwordDigest = pbkdf2Sync(adminPassword, passwordSalt, 600_000, 32, "sha256");
const adminPasswordHash = `pbkdf2-sha256:600000:${passwordSalt.toString("base64url")}:${passwordDigest.toString("base64url")}`;
const authSecret = Buffer.alloc(32, 11).toString("base64url");
const testDatabaseFilename = `chandi-ghar-test-${process.pid}-${Date.now()}.db`;
const testDatabaseUrl = `file:.data/${testDatabaseFilename}`;
const testDatabaseFiles = [
  new URL(`../.data/${testDatabaseFilename}`, import.meta.url),
  new URL(`../.data/${testDatabaseFilename}-shm`, import.meta.url),
  new URL(`../.data/${testDatabaseFilename}-wal`, import.meta.url),
];

let server;
let serverOutput = "";

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(origin, { redirect: "manual" });
      if (response.status < 500) return;
    } catch {
      // The production server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Next.js did not start in time.\n${serverOutput}`);
}

before(async () => {
  server = spawn(process.execPath, [nextCli, "start", "-p", String(port)], {
    cwd: projectRoot,
    env: {
      ...process.env,
      CHANDI_ALLOW_DEFAULTS: "false",
      ADMIN_EMAILS: adminEmail,
      ADMIN_PASSWORD_HASH: adminPasswordHash,
      AUTH_SECRET: authSecret,
      BLOB_READ_WRITE_TOKEN: "",
      LOCAL_ADMIN: "false",
      NODE_ENV: "production",
      TURSO_AUTH_TOKEN: "",
      TURSO_DATABASE_TURSO_AUTH_TOKEN: "",
      TURSO_DATABASE_URL: testDatabaseUrl,
      VERCEL: "",
      VERCEL_ENV: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (chunk) => { serverOutput += chunk.toString(); });
  server.stderr.on("data", (chunk) => { serverOutput += chunk.toString(); });
  await waitForServer();
});

after(async () => {
  if (server && !server.killed) {
    server.kill();
    await Promise.race([
      once(server, "exit"),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ]);
  }
  await Promise.all(testDatabaseFiles.map((path) => rm(path, { force: true })));
});

test("renders the storefront and product detail through Next.js", async () => {
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = (await response.text()).replaceAll("<!-- -->", "");
  assert.match(html, /CHANDI GHAR/i);
  assert.match(html, /Silver, kept close\./i);
  assert.match(html, /10 months to something timeless/i);
  assert.match(html, /Vinod Kumar/i);
  assert.match(html, /chandi-ghar-hero-silver-collection\.jpg/i);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);

  const productResponse = await fetch(`${origin}/product/noor-oxidised-ring`);
  assert.equal(productResponse.status, 200);
  const productHtml = (await productResponse.text()).replaceAll("<!-- -->", "");
  assert.match(productHtml, /Noor Oxidised Ring/i);
  assert.match(productHtml, /Price breakup/i);
});

async function signIn() {
  const response = await fetch(`${origin}/api/admin/login`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      "sec-fetch-site": "same-origin",
    },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  });
  const responseBody = await response.clone().text();
  assert.equal(response.status, 200, responseBody);
  const setCookie = response.headers.get("set-cookie") ?? "";
  assert.match(setCookie, /HttpOnly/i);
  return setCookie.split(";", 1)[0];
}

test("keeps admin APIs protected and accepts the owner session", async () => {
  const statusResponse = await fetch(`${origin}/api/admin/status`);
  assert.equal(statusResponse.status, 200);
  const status = await statusResponse.json();
  assert.equal(status.authenticated, false);
  assert.equal(status.authorized, false);

  const cookie = await signIn();

  const dataResponse = await fetch(`${origin}/api/admin/data`, { headers: { cookie } });
  assert.equal(dataResponse.status, 200);
  const data = await dataResponse.json();
  assert.equal(data.publicData.settings.brandName, "CHANDI GHAR");
  assert.ok(data.products.length >= 6);
});

test("accepts, lists, and removes a storefront enquiry", async () => {
  const cookie = await signIn();
  const marker = `vercel-smoke-${process.pid}-${Date.now()}`;
  const createResponse = await fetch(`${origin}/api/enquiries`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Deployment Test",
      email: "deployment-test@example.com",
      message: marker,
      type: "contact",
    }),
  });
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();
  assert.ok(Number(created.id) > 0);

  const dataResponse = await fetch(`${origin}/api/admin/data`, { headers: { cookie } });
  const data = await dataResponse.json();
  const enquiry = data.enquiries.find((item) => item.message === marker);
  assert.ok(enquiry, "The new enquiry should appear in the owner inbox");

  const deleteResponse = await fetch(`${origin}/api/admin/data`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      cookie,
      origin,
      "sec-fetch-site": "same-origin",
    },
    body: JSON.stringify({ resource: "enquiry", action: "delete", payload: { id: enquiry.id } }),
  });
  assert.equal(deleteResponse.status, 200);
});

test("uploads a verified product image and cleans it up with the product", async () => {
  const cookie = await signIn();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  const form = new FormData();
  form.append("file", new Blob([png], { type: "image/png" }), "deployment-test.png");
  form.append("altText", "Deployment test image");

  const uploadResponse = await fetch(`${origin}/api/admin/upload`, {
    method: "POST",
    headers: { cookie, origin, "sec-fetch-site": "same-origin" },
    body: form,
  });
  assert.equal(uploadResponse.status, 201, await uploadResponse.clone().text());
  const uploaded = await uploadResponse.json();
  assert.match(uploaded.url, /^\/api\/media\//);

  const mediaResponse = await fetch(new URL(uploaded.url, origin));
  assert.equal(mediaResponse.status, 200);
  assert.equal(mediaResponse.headers.get("content-type"), "image/png");

  const slug = `deployment-image-${process.pid}-${Date.now()}`;
  const createProductResponse = await fetch(`${origin}/api/admin/data`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      cookie,
      origin,
      "sec-fetch-site": "same-origin",
    },
    body: JSON.stringify({
      resource: "product",
      action: "create",
      payload: {
        name: "Deployment Image Test",
        slug,
        categorySlug: "rings",
        imageUrl: uploaded.url,
        gallery: [uploaded.url],
        visible: false,
      },
    }),
  });
  assert.equal(createProductResponse.status, 200, await createProductResponse.clone().text());

  const dataResponse = await fetch(`${origin}/api/admin/data`, { headers: { cookie } });
  const data = await dataResponse.json();
  const product = data.products.find((item) => item.slug === slug);
  assert.ok(product, "The image test product should have been created");

  const deleteProductResponse = await fetch(`${origin}/api/admin/data`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      cookie,
      origin,
      "sec-fetch-site": "same-origin",
    },
    body: JSON.stringify({ resource: "product", action: "delete", payload: { id: product.id } }),
  });
  assert.equal(deleteProductResponse.status, 200, await deleteProductResponse.clone().text());

  const deletedMediaResponse = await fetch(new URL(uploaded.url, origin));
  assert.equal(deletedMediaResponse.status, 404);
});
