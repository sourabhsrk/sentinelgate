import "server-only";
import { Worker } from "node:worker_threads";

/**
 * Runs a regex against inputs known to trigger slow backtracking, in a worker thread that is
 * killed after `timeoutMs`. Catches what static analysis misses (e.g. overlapping alternation `(a|a)*`).
 * Matching uses the same flags as the pipeline ("giu").
 */
const WORKER_CODE = `
const { parentPort, workerData } = require("node:worker_threads");
const re = new RegExp(workerData.pattern, "giu");
for (const s of workerData.inputs) { re.lastIndex = 0; re.test(s); }
parentPort.postMessage("done");
`;

function adversarialInputs(pattern: string): string[] {
  const literals = [...new Set(pattern.replace(/\\[a-z]/gi, "").match(/[\p{L}\p{N}_ -]/gu) ?? [])].slice(0, 12);
  const units = [...new Set(["a", "A", "0", "1", " ", "-", "_", ".", "ab", "a1", "\t", ...literals])];
  // Long runs of one unit with a non-matching tail force a backtracking engine to try every split.
  return units.map((u) => u.repeat(Math.ceil(3000 / u.length)) + "!\u0000");
}

export async function probeRegex(pattern: string, timeoutMs = 300): Promise<{ ok: true } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    const worker = new Worker(WORKER_CODE, { eval: true, workerData: { pattern, inputs: adversarialInputs(pattern) } });
    const timer = setTimeout(() => {
      void worker.terminate();
      resolve({ ok: false, error: "This pattern is too slow on long inputs (it timed out in a test run). Simplify it." });
    }, timeoutMs);
    worker.once("message", () => {
      clearTimeout(timer);
      void worker.terminate();
      resolve({ ok: true });
    });
    worker.once("error", () => {
      clearTimeout(timer);
      resolve({ ok: false, error: "This pattern failed in a test run." });
    });
  });
}
