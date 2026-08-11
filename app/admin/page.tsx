import type { Metadata } from "next";
import { headers } from "next/headers";
import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { AdminClient } from "./AdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Store Admin",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "";
  const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  if (!local) await requireChatGPTUser("/admin");
  return <AdminClient />;
}
