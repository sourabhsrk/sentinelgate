import type { FastifyPluginAsync } from "fastify";
import type { AppDeps } from "../app.ts";

export const healthRoutes: FastifyPluginAsync<{ deps: AppDeps }> = async (app, { deps }) => {
  // Liveness: cheap, no dependencies. Point uptime monitors here.
  app.get("/health", async () => ({
    status: "ok",
    uptimeSec: Math.round(process.uptime()),
    layers: {
      rules: true,
      embedding: !!(deps.pipeline.embedder && deps.pipeline.attackIndex),
      judge: !!deps.pipeline.judge,
    },
  }));

  // Readiness: can we reach Postgres?
  app.get("/health/ready", async (_req, reply) => {
    try {
      await deps.ping();
      return { status: "ready" };
    } catch {
      return reply.status(503).send({ status: "unavailable" });
    }
  });
};
