import { createHmac, pbkdf2, randomBytes, timingSafeEqual } from "node:crypto";

const PASSWORD_ALGORITHM = "pbkdf2-sha256";
const MIN_PASSWORD_ITERATIONS = 600_000;
const MAX_PASSWORD_ITERATIONS = 2_000_000;
const PASSWORD_SALT_BYTES = 16;
const PASSWORD_DIGEST_BYTES = 32;
const SESSION_VERSION = "v1";
const SESSION_CONTEXT = "chandi-admin-session:v1.";
const SESSION_SECONDS = 8 * 60 * 60;
const CLOCK_SKEW_SECONDS = 60;
const PRODUCTION_COOKIE = "__Host-chandi-admin";
const DEVELOPMENT_COOKIE = "chandi-admin";

type PasswordHash = {
  iterations: number;
  salt: Buffer;
  digest: Buffer;
};

type SessionPayload = {
  sub: string;
  iat: number;
  exp: number;
  nonce: string;
};

export type AdminIdentity = {
  userId: string;
  email: string;
  local: boolean;
};

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function configuredAdminEmails() {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(/[,;\n]/)
      .map(normalizeEmail)
      .filter(Boolean),
  );
}

function decodeCanonicalBase64Url(value: string, expectedBytes?: number) {
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const decoded = Buffer.from(value, "base64url");
  if (decoded.toString("base64url") !== value) return null;
  if (expectedBytes !== undefined && decoded.length !== expectedBytes) return null;
  return decoded;
}

function passwordHash(): PasswordHash | null {
  const parts = (process.env.ADMIN_PASSWORD_HASH ?? "").split(":");
  if (parts.length !== 4 || parts[0] !== PASSWORD_ALGORITHM) return null;

  const iterations = Number(parts[1]);
  if (!Number.isSafeInteger(iterations) || iterations < MIN_PASSWORD_ITERATIONS || iterations > MAX_PASSWORD_ITERATIONS) {
    return null;
  }

  const salt = decodeCanonicalBase64Url(parts[2], PASSWORD_SALT_BYTES);
  const digest = decodeCanonicalBase64Url(parts[3], PASSWORD_DIGEST_BYTES);
  return salt && digest ? { iterations, salt, digest } : null;
}

function authSecret() {
  return decodeCanonicalBase64Url(process.env.AUTH_SECRET ?? "", 32);
}

export function isAdminAuthConfigured() {
  return configuredAdminEmails().size > 0 && Boolean(passwordHash()) && Boolean(authSecret());
}

function derivePassword(password: string, hash: PasswordHash) {
  return new Promise<Buffer>((resolve, reject) => {
    pbkdf2(password, hash.salt, hash.iterations, PASSWORD_DIGEST_BYTES, "sha256", (error, derived) => {
      if (error) reject(error);
      else resolve(derived);
    });
  });
}

export async function verifyAdminCredentials(email: string, password: string) {
  const hash = passwordHash();
  if (!hash || !authSecret()) return false;
  if (!password || Buffer.byteLength(password, "utf8") > 1024) return false;

  const derived = await derivePassword(password, hash);
  const passwordMatches = derived.length === hash.digest.length && timingSafeEqual(derived, hash.digest);
  const emailAllowed = configuredAdminEmails().has(normalizeEmail(email));
  return passwordMatches && emailAllowed;
}

function isProductionCookie() {
  return process.env.NODE_ENV === "production";
}

function sessionCookieName() {
  return isProductionCookie() ? PRODUCTION_COOKIE : DEVELOPMENT_COOKIE;
}

function signSessionPayload(payloadSegment: string, secret: Buffer) {
  return createHmac("sha256", secret).update(`${SESSION_CONTEXT}${payloadSegment}`).digest();
}

export function createAdminSessionToken(email: string) {
  const secret = authSecret();
  const normalizedEmail = normalizeEmail(email);
  if (!secret || !configuredAdminEmails().has(normalizedEmail)) {
    throw new Error("Admin authentication is not configured.");
  }

  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: normalizedEmail,
    iat: now,
    exp: now + SESSION_SECONDS,
    nonce: randomBytes(12).toString("base64url"),
  };
  const payloadSegment = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signSessionPayload(payloadSegment, secret).toString("base64url");
  return `${SESSION_VERSION}.${payloadSegment}.${signature}`;
}

function verifyAdminSessionToken(token: string) {
  if (!token || token.length > 2048) return null;
  const [version, payloadSegment, signatureSegment, ...extra] = token.split(".");
  if (version !== SESSION_VERSION || !payloadSegment || !signatureSegment || extra.length) return null;

  const secret = authSecret();
  const suppliedSignature = decodeCanonicalBase64Url(signatureSegment, 32);
  if (!secret || !suppliedSignature) return null;
  const expectedSignature = signSessionPayload(payloadSegment, secret);
  if (!timingSafeEqual(suppliedSignature, expectedSignature)) return null;

  const payloadBytes = decodeCanonicalBase64Url(payloadSegment);
  if (!payloadBytes || payloadBytes.length > 1024) return null;

  let payload: SessionPayload;
  try {
    payload = JSON.parse(payloadBytes.toString("utf8")) as SessionPayload;
  } catch {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (
    typeof payload.sub !== "string" ||
    payload.sub !== normalizeEmail(payload.sub) ||
    typeof payload.nonce !== "string" ||
    !/^[A-Za-z0-9_-]{16}$/.test(payload.nonce) ||
    !Number.isSafeInteger(payload.iat) ||
    !Number.isSafeInteger(payload.exp) ||
    payload.iat > now + CLOCK_SKEW_SECONDS ||
    payload.exp <= now ||
    payload.exp <= payload.iat ||
    payload.exp - payload.iat > SESSION_SECONDS
  ) {
    return null;
  }

  return payload;
}

function cookieValue(request: Request, name: string) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return "";
    }
  }
  return "";
}

export function createAdminSessionCookie(token: string) {
  const secure = isProductionCookie() ? "; Secure" : "";
  return `${sessionCookieName()}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}; Priority=High${secure}`;
}

export function clearAdminSessionCookie() {
  const secure = isProductionCookie() ? "; Secure" : "";
  return `${sessionCookieName()}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0; Priority=High${secure}`;
}

function localAdminEnabled(url: URL) {
  const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
  return (
    process.env.NODE_ENV === "development" &&
    process.env.VERCEL !== "1" &&
    process.env.CHANDI_LOCAL_ADMIN_BINDING === "loopback" &&
    loopback &&
    process.env.LOCAL_ADMIN?.trim().toLowerCase() === "true"
  );
}

export function isSameOriginAdminRequest(request: Request) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (!origin || origin === "null" || (fetchSite && fetchSite !== "same-origin")) return false;
  try {
    const suppliedOrigin = new URL(origin).origin;
    const requestUrl = new URL(request.url);
    const requestHost = request.headers.get("host") || requestUrl.host;
    const protocol = process.env.VERCEL === "1" ? "https:" : requestUrl.protocol;
    const publicOrigin = new URL(`${protocol}//${requestHost}`).origin;
    return suppliedOrigin === requestUrl.origin || suppliedOrigin === publicOrigin;
  } catch {
    return false;
  }
}

export function getRequestIdentity(request: Request): AdminIdentity | null {
  const url = new URL(request.url);
  if (localAdminEnabled(url)) {
    return { userId: "local-preview", email: "local@preview.test", local: true };
  }

  const payload = verifyAdminSessionToken(cookieValue(request, sessionCookieName()));
  if (!payload) return null;
  return { userId: `owner:${payload.sub}`, email: payload.sub, local: false };
}

export async function getAdminAccess(request: Request) {
  const identity = getRequestIdentity(request);
  const adminEmails = configuredAdminEmails();
  const configured = isAdminAuthConfigured();
  const authorized = Boolean(
    identity && (identity.local || (configured && adminEmails.has(normalizeEmail(identity.email)))),
  );

  return {
    identity,
    claimed: configured || Boolean(identity?.local),
    authorized,
  };
}

export async function requireAdmin(request: Request) {
  const unsafeMethod = !["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase());
  if (unsafeMethod && !isSameOriginAdminRequest(request)) {
    const access = await getAdminAccess(request);
    return { access, response: Response.json({ error: "The request origin is not allowed." }, { status: 403 }) };
  }

  const access = await getAdminAccess(request);
  if (!access.identity) {
    return { access, response: Response.json({ error: "Sign in is required." }, { status: 401 }) };
  }
  if (!access.authorized) {
    return { access, response: Response.json({ error: "This account is not authorized." }, { status: 403 }) };
  }
  return { access, response: null };
}
