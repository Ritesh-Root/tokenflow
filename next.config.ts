import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // We run a custom server (server.ts) so Socket.io and Next share one port.
  reactStrictMode: true,
  // Pin the workspace root (a stray lockfile exists in the home dir).
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
