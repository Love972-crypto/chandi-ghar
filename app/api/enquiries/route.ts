import { claimDedupe, consumeRateLimit, getRequestFingerprints, sha256 } from "@/app/lib/abuse-control";
import { ensureDatabase } from "@/db/bootstrap";

const allowedTypes = new Set(["contact", "product", "kitty"]);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type KittyRow = {
  min_amount: number;
  max_amount: number;
  step_amount: number;
  active: number;
};

function text(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function errorResponse(error: string, status: number, headers?: HeadersInit) {
  return Response.json({ error }, { status, headers });
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return errorResponse("Send the enquiry as JSON.", 415);
  }

  const rawBody = await request.text();
  if (rawBody.length > 10_000) return errorResponse("The enquiry is too large.", 413);

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return errorResponse("The enquiry is not valid JSON.", 400);
  }

  const name = text(body.name, 100);
  const email = text(body.email, 160).toLowerCase();
  const phone = text(body.phone, 40);
  const phoneDigits = phone.replace(/\D/g, "");
  const message = text(body.message, 1600);
  const type = text(body.type, 20) || "contact";
  const productSlug = type === "product" ? text(body.productSlug, 120) : "";
  const kittyAmount = type === "kitty" ? Number(body.kittyAmount) : null;

  if (!name || !message || !allowedTypes.has(type)) {
    return errorResponse("Name, message and a valid enquiry type are required.", 400);
  }
  if (!email && !phone) return errorResponse("Add an email address or mobile number.", 400);
  if (email && !emailPattern.test(email)) return errorResponse("Enter a valid email address.", 400);
  if (phone && (phoneDigits.length < 7 || phoneDigits.length > 15)) {
    return errorResponse("Enter a valid mobile number.", 400);
  }

  try {
    const database = await ensureDatabase();
    const fingerprints = await getRequestFingerprints(request);
    const rate = await consumeRateLimit(database, {
      scope: "enquiry",
      fingerprint: fingerprints.rate,
      limit: 6,
      windowSeconds: 10 * 60,
    });
    if (!rate.allowed) {
      return errorResponse("Too many enquiries were sent. Please try again shortly.", 429, {
        "retry-after": String(rate.retryAfterSeconds),
      });
    }

    if (type === "product") {
      if (!productSlug) return errorResponse("Choose a valid product.", 400);
      const product = await database
        .prepare(`SELECT products.id FROM products
          INNER JOIN categories ON categories.slug = products.category_slug
          WHERE products.slug = ? AND products.visible = 1 AND categories.active = 1
          LIMIT 1`)
        .bind(productSlug)
        .first<{ id: number }>();
      if (!product) return errorResponse("That product is no longer available.", 400);
    }

    if (type === "kitty") {
      const kitty = await database.prepare("SELECT min_amount, max_amount, step_amount, active FROM kitty_settings WHERE id = 1").first<KittyRow>();
      const step = Math.max(1, Number(kitty?.step_amount ?? 0));
      if (!kitty?.active) return errorResponse("The kitty plan is not accepting enquiries right now.", 400);
      if (
        kittyAmount === null ||
        !Number.isInteger(kittyAmount) ||
        kittyAmount < kitty.min_amount ||
        kittyAmount > kitty.max_amount ||
        (kittyAmount - kitty.min_amount) % step !== 0
      ) {
        return errorResponse("Choose an amount offered by the current kitty plan.", 400);
      }
    }

    const requestHash = await sha256(JSON.stringify({ name, email, phone, message, type, productSlug, kittyAmount }));
    const claimed = await claimDedupe(database, {
      scope: "enquiry",
      fingerprint: fingerprints.client,
      requestHash,
      ttlSeconds: 10 * 60,
    });
    if (!claimed) return Response.json({ ok: true, duplicate: true }, { status: 200 });

    const result = await database
      .prepare(`INSERT INTO enquiries (
        name, email, phone, message, type, product_slug, kitty_amount, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'new')`)
      .bind(name, email, phone, message, type, productSlug, kittyAmount)
      .run();

    return Response.json({ ok: true, id: result.meta.last_row_id }, { status: 201 });
  } catch {
    return errorResponse("The enquiry could not be saved right now.", 503);
  }
}
