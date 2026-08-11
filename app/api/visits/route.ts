import { claimDedupe, consumeRateLimit, getRequestFingerprints, sha256 } from "@/app/lib/abuse-control";
import { ensureDatabase } from "@/db/bootstrap";

function chandigarhDay() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export async function POST(request: Request) {
  try {
    const database = await ensureDatabase();
    const fingerprints = await getRequestFingerprints(request);
    const rate = await consumeRateLimit(database, {
      scope: "visit",
      fingerprint: fingerprints.rate,
      limit: 30,
      windowSeconds: 10 * 60,
    });
    if (!rate.allowed) {
      return Response.json(
        { ok: false, error: "Visit limit reached." },
        { status: 429, headers: { "retry-after": String(rate.retryAfterSeconds) } },
      );
    }

    const day = chandigarhDay();
    const claimed = await claimDedupe(database, {
      scope: "visit-day",
      fingerprint: fingerprints.client,
      requestHash: await sha256(day),
      ttlSeconds: 48 * 60 * 60,
    });
    if (!claimed) return Response.json({ ok: true, duplicate: true }, { status: 200 });

    await database
      .prepare(`INSERT INTO visit_days (day, count) VALUES (?, 1)
        ON CONFLICT(day) DO UPDATE SET count = count + 1`)
      .bind(day)
      .run();
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return Response.json({ ok: false }, { status: 202 });
  }
}
