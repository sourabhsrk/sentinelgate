import type { FastifyBaseLogger } from "fastify";
import { DEFAULT_POLICY } from "@sentinelgate/shared";
import { describe, expect, it, vi } from "vitest";
import type { LogEntry } from "../src/ports.ts";
import { cachedKeyStore, KEY_TTL_MS, UNKNOWN_KEY_TTL_MS } from "../src/stores/keyStore.ts";
import { batchedLogSink } from "../src/stores/logSink.ts";
import { cachedPolicyStore, POLICY_TTL_MS } from "../src/stores/policyStore.ts";

const silent = { warn: () => {}, error: () => {} } as unknown as FastifyBaseLogger;

describe("cachedKeyStore", () => {
  it("caches hits for 30 s and misses for 10 s", async () => {
    let t = 0;
    const findActiveByHash = vi.fn(async (h: string) => (h === "good" ? { apiKeyId: "k", orgId: "o" } : null));
    const store = cachedKeyStore({ findActiveByHash, touchLastUsed: async () => {} }, silent, () => t);
    await store.resolve("good");
    await store.resolve("bad");
    await store.resolve("good");
    await store.resolve("bad");
    expect(findActiveByHash).toHaveBeenCalledTimes(2);
    t = UNKNOWN_KEY_TTL_MS + 1;
    await store.resolve("bad");
    await store.resolve("good");
    expect(findActiveByHash).toHaveBeenCalledTimes(3);
    t = KEY_TTL_MS + 1;
    await store.resolve("good");
    expect(findActiveByHash).toHaveBeenCalledTimes(4);
  });
  it("deduplicates concurrent lookups", async () => {
    const findActiveByHash = vi.fn(async () => ({ apiKeyId: "k", orgId: "o" }));
    const store = cachedKeyStore({ findActiveByHash, touchLastUsed: async () => {} }, silent);
    await Promise.all([store.resolve("h"), store.resolve("h"), store.resolve("h")]);
    expect(findActiveByHash).toHaveBeenCalledTimes(1);
  });
  it("throttles lastUsedAt writes to one a minute", () => {
    let t = 0;
    const touchLastUsed = vi.fn(async () => {});
    const store = cachedKeyStore({ findActiveByHash: async () => null, touchLastUsed }, silent, () => t);
    store.touch("k");
    store.touch("k");
    t = 61_000;
    store.touch("k");
    expect(touchLastUsed).toHaveBeenCalledTimes(2);
  });
});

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
