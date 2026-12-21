import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { defineConfig, env } from "prisma/config";

// One .env at the repo root serves every app and package.
config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // The CLI (migrate, studio) uses the DIRECT connection; pgbouncer can't run migrations.
  // The running apps use the pooled DATABASE_URL through the driver adapter (src/client.ts).
  datasource: { url: env("DIRECT_URL") },
});
