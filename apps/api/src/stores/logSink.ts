import type { FastifyBaseLogger } from "fastify";
import type { LogEntry, LogSink, RequestLogRepository } from "../ports.ts";

export interface LogSinkOptions {
  /** Rows waiting while a write is running; beyond this the oldest are dropped. */
  maxQueue: number;
  /** A request waits at most this long for its log. The write itself carries on. */
  maxWaitMs: number;
}

/**
 * Writes RequestLog rows while the request is still open. Cloud Run may freeze the CPU as soon as a response is sent,
 * so nothing may depend on a timer or on work left for afterwards. Rows that arrive during a write share the next one.
 * Never rejects: a logging problem must not change a verdict.
 */
export function requestLogSink(
  repo: RequestLogRepository,
  log: FastifyBaseLogger,
  opts: LogSinkOptions = { maxQueue: 1_000, maxWaitMs: 1_000 },
): LogSink {
  let queue: LogEntry[] = [];
  /** The last write scheduled so far. */
  let last: Promise<void> = Promise.resolve();
  /** A scheduled write that hasn't started, so new rows can still join it. */
  let next: Promise<void> | null = null;

  const write = async (): Promise<void> => {
    const batch = queue;
    queue = [];
    next = null;
    try {
      await repo.insertMany(batch);
    } catch (err) {
      log.error({ err, dropped: batch.length }, "failed to write request logs");
    }
  };

  return {
    async save(entry) {
      if (queue.length >= opts.maxQueue) {
        queue.shift();
        log.warn("request log queue full, dropping oldest entry");
      }
      queue.push(entry);
      if (!next) last = next = last.then(write);

      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(() => {
          log.warn("request log write is slow; responding before it finishes");
          resolve();
        }, opts.maxWaitMs);
      });
      await Promise.race([next, timeout]);
      clearTimeout(timer);
    },
    flush: () => last,
  };
}
