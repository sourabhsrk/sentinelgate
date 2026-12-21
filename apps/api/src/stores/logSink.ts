import type { FastifyBaseLogger } from "fastify";
import type { LogEntry, LogSink, RequestLogRepository } from "../ports.ts";

export interface BatchOptions {
  intervalMs: number;
  batchSize: number;
  maxQueue: number;
}

/**
 * Batches RequestLog inserts off the request path: flush every second or every 100 rows.
 * Bounded so a DB outage can't exhaust memory (oldest entries are dropped and logged).
 */
export function batchedLogSink(
  repo: RequestLogRepository,
  log: FastifyBaseLogger,
  opts: BatchOptions = { intervalMs: 1_000, batchSize: 100, maxQueue: 10_000 },
): LogSink & { stop(): Promise<void> } {
  let queue: LogEntry[] = [];
  let flushing: Promise<void> | null = null;

  const flush = async (): Promise<void> => {
    if (flushing) await flushing;
    if (!queue.length) return;
    const batch = queue;
    queue = [];
    flushing = repo
      .insertMany(batch)
      .then(() => undefined)
      .catch((err: unknown) => log.error({ err, dropped: batch.length }, "failed to write request logs"))
      .finally(() => {
        flushing = null;
      });
    await flushing;
  };

  const timer = setInterval(() => void flush(), opts.intervalMs);
  timer.unref();

  return {
    enqueue(entry) {
      if (queue.length >= opts.maxQueue) {
        queue.shift();
        log.warn("request log queue full, dropping oldest entry");
      }
      queue.push(entry);
      if (queue.length >= opts.batchSize) void flush();
    },
    flush,
    async stop() {
      clearInterval(timer);
      await flush();
    },
  };
}
