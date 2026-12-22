import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AppDeps } from "../ports.ts";

const Liveness = z.object({
  status: z.literal("ok"),
  uptimeSec: z.number(),
  layers: z.object({ rules: z.boolean(), embedding: z.boolean(), judge: z.boolean() }),
});
const Readiness = z.object({ status: z.enum(["ready", "unavailable"]) });

export const healthRoutes: FastifyPluginAsyncZod<{ deps: Pick<AppDeps, "pipeline" | "ping"> }> = async (app, { deps }) => {
  // Liveness: cheap, no dependencies. Point uptime monitors here.
  app.get("/health", { schema: { tags: ["health"], response: { 200: Liveness } } }, async () => ({
    status: "ok" as const,
    uptimeSec: Math.round(process.uptime()),
    layers: {
      rules: true,
      embedding: !!(deps.pipeline.embedder && deps.pipeline.attackIndex),
      judge: !!deps.pipeline.judge,
    },
  }));

  // Readiness: can we reach Postgres?
  app.get("/health/ready", { schema: { tags: ["health"], response: { 200: Readiness, 503: Readiness } } }, async (_req, reply) => {
    try {
      await deps.ping();
      return { status: "ready" as const };
    } catch {
      return reply.status(503).send({ status: "unavailable" });
    }
  });
};
