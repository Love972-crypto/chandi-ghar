import type { Database } from "@/db";
import { isIP } from "node:net";

type RateLimitOptions = {
  scope: string;
  fingerprint: string;
  limit: number;
  windowSeconds: number;
};

type DedupeOptions = {
  scope: string;
  fingerprint: string;
  requestHash: string;
  ttlSeconds: number;
};

function firstValidAddress(value: string | null) {
  if (!value) return null;
  for (const candidate of value.split(",")) {
    const address = candidate.trim();
    if (address.length <= 64 && isIP(address)) return address;
  }
  return null;
}

function forwardedAddress(request: Request) {
  if (process.env.VERCEL === "1") {
    return (
      firstValidAddress(request.headers.get("x-vercel-forwarded-for")) ??
      firstValidAddress(request.headers.get("x-forwarded-for")) ??
      "vercel-unknown"
    );
  }

  // A self-hosted/local Request does not expose its TCP peer. Treat all such
  // requests as one conservative bucket instead of trusting client headers.
  return "local-untrusted";
}

export async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function getRequestFingerprints(request: Request) {
  const address = forwardedAddress(request).slice(0, 100);
  const userAgent = (request.headers.get("user-agent") ?? "unknown").slice(0, 240);
  const language = (request.headers.get("accept-language") ?? "unknown").slice(0, 120);

  const [rate, client] = await Promise.all([
    sha256(`chandi-ghar:rate:v1:${address}`),
    sha256(`chandi-ghar:client:v1:${address}\n${userAgent}\n${language}`),
  ]);

  return { rate, client };
}

export async function consumeRateLimit(database: Database, options: RateLimitOptions) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(now / options.windowSeconds) * options.windowSeconds;
  const result = await database
    .prepare(`INSERT INTO request_buckets (scope, fingerprint, window_start, count)
      VALUES (?, ?, ?, 1)
      ON CONFLICT(scope, fingerprint, window_start) DO UPDATE SET
        count = request_buckets.count + 1,
        updated_at = CURRENT_TIMESTAMP
      WHERE request_buckets.count < ?`)
    .bind(options.scope, options.fingerprint, windowStart, options.limit)
    .run();

  return {
    allowed: Number(result.meta.changes ?? 0) > 0,
    retryAfterSeconds: Math.max(1, windowStart + options.windowSeconds - now),
  };
}

export async function claimDedupe(database: Database, options: DedupeOptions) {
  const now = Math.floor(Date.now() / 1000);
  const results = await database.batch([
    database
      .prepare(`DELETE FROM request_dedupes
        WHERE scope = ? AND fingerprint = ? AND request_hash = ? AND expires_at <= ?`)
      .bind(options.scope, options.fingerprint, options.requestHash, now),
    database
      .prepare(`INSERT OR IGNORE INTO request_dedupes (
        scope, fingerprint, request_hash, expires_at
      ) VALUES (?, ?, ?, ?)`)
      .bind(options.scope, options.fingerprint, options.requestHash, now + options.ttlSeconds),
  ]);

  return Number(results[1]?.meta.changes ?? 0) > 0;
}

export async function pruneAbuseRecords(database: Database) {
  const now = Math.floor(Date.now() / 1000);
  await database.batch([
    database.prepare("DELETE FROM request_dedupes WHERE expires_at <= ?").bind(now),
    database.prepare("DELETE FROM request_buckets WHERE window_start < ?").bind(now - 2 * 24 * 60 * 60),
  ]);
}
