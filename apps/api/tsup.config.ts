import { defineConfig } from "tsup";

/**
 * Self-contained production bundle: workspace packages ship TypeScript source and pnpm keeps
 * their deps (pg, Prisma) out of this app's node_modules, so everything is bundled.
 * The banner gives bundled CommonJS deps (pg) a working `require` inside ESM.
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
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
