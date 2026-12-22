import type { FastifyBaseLogger } from "fastify";
import { DEFAULT_POLICY } from "@sentinelgate/shared";
import { describe, expect, it, vi } from "vitest";
import type { LogEntry } from "../src/ports.ts";
import { requestLogSink } from "../src/stores/logSink.ts";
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

describe("requestLogSink", () => {
  const entry = (id: string) => ({ id }) as LogEntry;
  const ids = (rows: LogEntry[]) => rows.map((r) => r.id);

  it("resolves only after the row is written, and shares writes under load", async () => {
    const written: string[][] = [];
    const finish: (() => void)[] = [];
    const sink = requestLogSink(
      { insertMany: (rows) => new Promise<void>((resolve) => finish.push(() => { written.push(ids(rows)); resolve(); })) },
      silent,
      { maxQueue: 10, maxWaitMs: 5_000 },
    );
    let aSaved = false;
    const a = sink.save(entry("a")).then(() => { aSaved = true; });
    await vi.waitFor(() => expect(finish).toHaveLength(1));
    const rest = Promise.all([sink.save(entry("b")), sink.save(entry("c"))]);
    expect(aSaved).toBe(false);
    finish[0]!();
    await a;
    expect(written).toEqual([["a"]]);
    await vi.waitFor(() => expect(finish).toHaveLength(2));
    finish[1]!();
    await rest;
    expect(written).toEqual([["a"], ["b", "c"]]);
  });

  it("drops the oldest rows when full, survives DB errors and keeps working", async () => {
    const insertMany = vi.fn(async (_: LogEntry[]) => {});
    insertMany.mockRejectedValueOnce(new Error("db down"));
    const sink = requestLogSink({ insertMany }, silent, { maxQueue: 2, maxWaitMs: 5_000 });
    await Promise.all(["a", "b", "c"].map((id) => sink.save(entry(id))));
    await sink.save(entry("d"));
    expect(insertMany.mock.calls.map(([rows]) => ids(rows))).toEqual([["b", "c"], ["d"]]);
  });

  it("doesn't hold a response when the database is slow, and flush still waits for the write", async () => {
    let finish = () => {};
    const sink = requestLogSink({ insertMany: () => new Promise<void>((r) => { finish = r; }) }, silent, { maxQueue: 10, maxWaitMs: 20 });
    await sink.save(entry("a"));
    let flushed = false;
    const f = sink.flush().then(() => { flushed = true; });
    await new Promise((r) => setTimeout(r, 5));
    expect(flushed).toBe(false);
    finish();
    await f;
  });
});
