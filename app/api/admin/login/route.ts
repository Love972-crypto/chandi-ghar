import { consumeRateLimit, getRequestFingerprints } from "@/app/lib/abuse-control";
import {
  createAdminSessionCookie,
  createAdminSessionToken,
  isAdminAuthConfigured,
  isSameOriginAdminRequest,
  verifyAdminCredentials,
} from "@/app/lib/admin-auth";
import { ensureDatabase } from "@/db/bootstrap";

export const runtime = "nodejs";

function json(body: Record<string, unknown>, status: number, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("cache-control", "private, no-store");
  return Response.json(body, {
    status,
    headers: responseHeaders,
  });
}

export async function POST(request: Request) {
  if (!isSameOriginAdminRequest(request)) {
    return json({ error: "The request origin is not allowed." }, 403);
  }
  if (!isAdminAuthConfigured()) {
    console.error("[chandi-ghar] Admin login is missing a valid ADMIN_EMAILS, ADMIN_PASSWORD_HASH, or AUTH_SECRET value.");
    return json({ error: "Owner login is not configured." }, 503);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "Send login details as JSON." }, 415);
  }

  const rawBody = await request.text();
  if (rawBody.length > 4096) return json({ error: "Invalid email or password." }, 401);

  let body: { email?: unknown; password?: unknown };
  try {
    body = JSON.parse(rawBody) as { email?: unknown; password?: unknown };
  } catch {
    return json({ error: "Invalid email or password." }, 401);
  }

  const email = typeof body.email === "string" ? body.email.slice(0, 254) : "";
  const password = typeof body.password === "string" ? body.password : "";

  try {
    const database = await ensureDatabase();
    const fingerprints = await getRequestFingerprints(request);
    const rate = await consumeRateLimit(database, {
      scope: "admin-login",
      fingerprint: fingerprints.rate,
      limit: 5,
      windowSeconds: 15 * 60,
    });
    if (!rate.allowed) {
      return json(
        { error: "Too many sign-in attempts. Please try again later." },
        429,
        { "retry-after": String(rate.retryAfterSeconds) },
      );
    }
  } catch (error) {
    console.error("[chandi-ghar] Admin login rate limit is unavailable", error);
    return json({ error: "Owner login is temporarily unavailable." }, 503);
  }

  let valid = false;
  try {
    valid = await verifyAdminCredentials(email, password);
  } catch (error) {
    console.error("[chandi-ghar] Admin credential verification failed", error);
    return json({ error: "Owner login is temporarily unavailable." }, 503);
  }
  if (!valid) return json({ error: "Invalid email or password." }, 401);

  const normalizedEmail = email.trim().toLowerCase();
  const token = createAdminSessionToken(normalizedEmail);
  return json(
    { ok: true, email: normalizedEmail },
    200,
    { "set-cookie": createAdminSessionCookie(token) },
  );
}
