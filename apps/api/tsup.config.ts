import { cp } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineConfig } from "tsup";

const require = createRequire(import.meta.url);
const swaggerUiStatic = join(dirname(require.resolve("@fastify/swagger-ui")), "static");

/**
 * Self-contained production bundle: workspace packages ship TypeScript source and pnpm keeps
 * their deps (pg, Prisma) out of this app's node_modules, so everything is bundled.
 * The banner gives bundled CommonJS deps (pg) a working `require` inside ESM.
 * Swagger UI's static assets can't be bundled, so they're copied to dist/static (see app.ts).
 */
export default defineConfig({
  entry: ["src/main.ts"],
  format: ["esm"],
  platform: "node",
  target: "node20",
  sourcemap: true,
  clean: true,
  splitting: false,
  noExternal: [/.*/],
  onSuccess: () => cp(swaggerUiStatic, "dist/static", { recursive: true }),
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
