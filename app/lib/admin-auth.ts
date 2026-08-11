import { env } from "cloudflare:workers";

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
    (env.ADMIN_EMAILS ?? "")
      .split(/[,;\n]/)
      .map(normalizeEmail)
      .filter(Boolean),
  );
}

function localAdminEnabled(url: URL) {
  const localHost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  return localHost && env.LOCAL_ADMIN?.trim().toLowerCase() === "true";
}

export function getRequestIdentity(request: Request): AdminIdentity | null {
  const url = new URL(request.url);
  if (localAdminEnabled(url)) {
    return { userId: "local-preview", email: "local@preview.test", local: true };
  }

  const userId = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  if (!userId || !email) return null;
  return { userId, email: email.trim(), local: false };
}

export async function getAdminAccess(request: Request) {
  const identity = getRequestIdentity(request);
  const adminEmails = configuredAdminEmails();
  const authorized = Boolean(
    identity && (identity.local || adminEmails.has(normalizeEmail(identity.email))),
  );

  return {
    identity,
    claimed: adminEmails.size > 0 || Boolean(identity?.local),
    authorized,
  };
}

export async function requireAdmin(request: Request) {
  const access = await getAdminAccess(request);
  if (!access.identity) {
    return { access, response: Response.json({ error: "Sign in is required." }, { status: 401 }) };
  }
  if (!access.authorized) {
    return { access, response: Response.json({ error: "This account is not a Chandi Ghar administrator." }, { status: 403 }) };
  }
  return { access, response: null };
}
