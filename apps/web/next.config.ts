import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

// One .env at the repo root (see CLAUDE.md). On Vercel, env vars come from the project settings instead.
config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@sentinelgate/core", "@sentinelgate/db", "@sentinelgate/shared"],
  // Native-ish Node packages stay outside the bundle.
  serverExternalPackages: ["pg", "@prisma/adapter-pg", "@prisma/client"],
  poweredByHeader: false,
  // The dev server prints server action arguments by default. Ours are raw prompts, which are never logged.
  logging: { serverFunctions: false },
};

export default nextConfig;
