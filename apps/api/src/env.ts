import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// Local dev reads the repo-root .env; in production the host injects real env vars.
config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

const Env = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default("0.0.0.0"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DATABASE_URL: z.string().url(),
  CORS_ORIGINS: z.string().default(""),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(60),
  // The one API key, shared only by the owner's own apps (dashboard, Arena). Long and random.
  SENTINELGATE_API_KEY: z.string().min(32, "SENTINELGATE_API_KEY must be at least 32 characters (use a long random value)"),
  // The workspace every request acts for.
  SENTINELGATE_ORG_ID: z.string().min(1).default("demo_org"),
});

export type AppEnv = z.infer<typeof Env>;

export function loadEnv(): AppEnv {
  const parsed = Env.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment:\n" + z.prettifyError(parsed.error));
    process.exit(1);
  }
  return parsed.data;
}
