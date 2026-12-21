import type { FastifyBaseLogger } from "fastify";
import { DEFAULT_POLICY } from "@sentinelgate/shared";
import { describe, expect, it, vi } from "vitest";
import type { LogEntry } from "../src/ports.ts";
import { batchedLogSink } from "../src/stores/logSink.ts";
import { cachedPolicyStore, POLICY_TTL_MS } from "../src/stores/policyStore.ts";

const silent = { warn: () => {}, error: () => {} } as unknown as FastifyBaseLogger;

describe("cachedPolicyStore", () => {
  it("falls back to the default policy and caches for 60 s", async () => {
    let t = 0;
    const findActive = vi.fn(async () => null);
    const store = cachedPolicyStore({ findActive }, () => t);
    expect(await store.getActive("org")).toMatchObject({ ...DEFAULT_POLICY, id: "default:org" });
    await store.getActive("org");
    t = POLICY_TTL_MS + 1;
    await store.getActive("org");
    expect(findActive).toHaveBeenCalledTimes(2);
  });
});

describe("batchedLogSink", () => {
  const entry = (id: string) => ({ id }) as LogEntry;

  it("flushes when the batch fills and on stop", async () => {
    const insertMany = vi.fn(async () => {});
    const sink = batchedLogSink({ insertMany }, silent, { intervalMs: 60_000, batchSize: 2, maxQueue: 10 });
    sink.enqueue(entry("a"));
    sink.enqueue(entry("b"));
    await sink.flush();
    sink.enqueue(entry("c"));
    await sink.stop();
    expect(insertMany.mock.calls.map((c) => (c as unknown as [LogEntry[]])[0].map((e) => e.id))).toEqual([["a", "b"], ["c"]]);
  });
  it("drops the oldest entries when the queue is full and survives DB errors", async () => {
    const insertMany = vi.fn(async () => {
      throw new Error("db down");
    });
    const sink = batchedLogSink({ insertMany }, silent, { intervalMs: 60_000, batchSize: 100, maxQueue: 2 });
    ["a", "b", "c"].forEach((id) => sink.enqueue(entry(id)));
    await expect(sink.stop()).resolves.toBeUndefined();
    expect((insertMany.mock.calls[0] as unknown as [LogEntry[]])[0].map((e) => e.id)).toEqual(["b", "c"]);
  });
});
