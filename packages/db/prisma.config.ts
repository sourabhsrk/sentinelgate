import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { defineConfig } from "prisma/config";

// One .env at the repo root serves every app and package.
config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // The CLI (migrate, studio) uses the DIRECT connection; pgbouncer can't run migrations.
  // The running apps use the pooled DATABASE_URL through the driver adapter (src/client.ts).
  // Not required here: `prisma generate` (Docker, Vercel) never connects. `migrate` fails by itself when it is empty.
  datasource: { url: process.env.DIRECT_URL ?? "" },
});
