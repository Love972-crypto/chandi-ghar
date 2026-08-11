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

function forwardedAddress(request: Request) {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("true-client-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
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

export async function consumeRateLimit(database: D1Database, options: RateLimitOptions) {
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

export async function claimDedupe(database: D1Database, options: DedupeOptions) {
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

export async function pruneAbuseRecords(database: D1Database) {
  const now = Math.floor(Date.now() / 1000);
  await database.batch([
    database.prepare("DELETE FROM request_dedupes WHERE expires_at <= ?").bind(now),
    database.prepare("DELETE FROM request_buckets WHERE window_start < ?").bind(now - 2 * 24 * 60 * 60),
  ]);
}
