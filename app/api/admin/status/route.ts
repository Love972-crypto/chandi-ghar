import { getAdminAccess } from "@/app/lib/admin-auth";

export async function GET(request: Request) {
  try {
    const access = await getAdminAccess(request);
    return Response.json({
      authenticated: Boolean(access.identity),
      configured: access.claimed,
      claimed: access.claimed,
      authorized: access.authorized,
      email: access.identity?.email ?? "",
      local: access.identity?.local ?? false,
    });
  } catch {
    return Response.json({ error: "Admin access is unavailable." }, { status: 503 });
  }
}

export async function POST() {
  return Response.json(
    { error: "Self-service admin claiming is disabled. Configure ADMIN_EMAILS to grant access." },
    { status: 405, headers: { allow: "GET" } },
  );
}
