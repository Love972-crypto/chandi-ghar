import {
  clearAdminSessionCookie,
  isSameOriginAdminRequest,
} from "@/app/lib/admin-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginAdminRequest(request)) {
    return Response.json(
      { error: "The request origin is not allowed." },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
  }

  return new Response(null, {
    status: 204,
    headers: {
      "cache-control": "private, no-store",
      "set-cookie": clearAdminSessionCookie(),
    },
  });
}
