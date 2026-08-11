import type { NextConfig } from "next";

const allowedDevOrigins = (process.env.CHANDI_ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const nextConfig: NextConfig = allowedDevOrigins.length ? { allowedDevOrigins } : {};

export default nextConfig;
