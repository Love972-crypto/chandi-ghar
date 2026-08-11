import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

process.env.CHANDI_ALLOW_DEFAULTS = "true";

const workerUrl = new URL("../dist/server/index.js", import.meta.url);

async function render(path = "/") {
  const url = new URL(workerUrl.href);
  url.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(url.href);
  return worker.fetch(
    new Request(`http://localhost${path}`, { headers: { accept: "text/html", host: "localhost" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("renders the Chandi Ghar storefront without starter metadata", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  const visibleHtml = html.replaceAll("<!-- -->", "");
  assert.match(visibleHtml, /CHANDI GHAR/i);
  assert.match(visibleHtml, /Silver, kept close\./i);
  assert.match(visibleHtml, /10 months to something timeless/i);
  assert.match(visibleHtml, /Vinod Kumar/i);
  assert.match(visibleHtml, /chandi-ghar-hero-silver-collection\.webp/i);
  assert.doesNotMatch(visibleHtml, /Add (?:mobile|email|your .*address) in Admin/i);
  assert.doesNotMatch(visibleHtml, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("renders product and admin entry routes", async () => {
  const productResponse = await render("/product/noor-oxidised-ring");
  assert.equal(productResponse.status, 200);
  const productHtml = (await productResponse.text()).replaceAll("<!-- -->", "");
  assert.match(productHtml, /Noor Oxidised Ring/i);
  assert.match(productHtml, /Price breakup/i);

  const adminResponse = await render("/admin");
  assert.equal(adminResponse.status, 200);
  const adminHtml = await adminResponse.text();
  assert.match(adminHtml, /Opening Chandi Ghar Admin/i);
  assert.doesNotMatch(adminHtml, /Claim Chandi Ghar|Claim your store editor/i);
});

test("keeps the legacy image migration compatible with D1", async () => {
  const bootstrap = await readFile(new URL("../db/bootstrap.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../drizzle/0002_unusual_kitty_pryde.sql", import.meta.url), "utf8");
  assert.doesNotMatch(bootstrap, /gallery\s+LIKE/i);
  assert.doesNotMatch(migration, /gallery`?\s+LIKE/i);
});
