"use client";

import { useState, useTransition } from "react";
import type { Verdict } from "@sentinelgate/db";
import { runLayerTest, type LayerTestResult } from "@/app/tester/actions";
import { formatMs } from "@/lib/format";
import { LayerBars } from "./logs/LayerBars";
import { PromptBox } from "./PromptBox";
import { VerdictBadge } from "./VerdictBadge";

export function LayerTester() {
  const [text, setText] = useState("");
  const [everyLayer, setEveryLayer] = useState(false);
  const [result, setResult] = useState<LayerTestResult | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <section className="mt-6 rounded-lg border border-hairline bg-surface p-5" aria-label="Prompt to test">
        <PromptBox
          text={text}
          onText={(t) => {
            setText(t);
            setResult(null);
          }}
          pending={pending}
          submitLabel="Run layers"
          onSubmit={(prompt) => startTransition(async () => setResult(await runLayerTest(prompt, everyLayer)))}
        />
        <div className="mt-4 flex items-start gap-3 border-t border-hairline pt-4">
          <input
            id="every-layer"
            type="checkbox"
            checked={everyLayer}
            disabled={pending}
            onChange={(e) => {
              setEveryLayer(e.target.checked);
              setResult(null);
            }}
            className="mt-0.5 size-4 accent-accent"
          />
          <div>
            <label htmlFor="every-layer" className="text-sm font-medium">Run every layer</label>
            <p className="text-xs text-ink-muted">
              Normally clear cases stop early to save time and AI calls. Turn this on to hear from all three, even when one has already decided.
            </p>
          </div>
        </div>
      </section>

      <div aria-live="polite">
        {pending ? (
          <p className="mt-4 text-sm text-ink-muted">Running the layers…</p>
        ) : result && !result.ok ? (
          <p className="mt-4 rounded-md border border-critical/40 px-3 py-2 text-sm" role="alert">{result.error}</p>
        ) : result?.ok ? (
          <Result r={result} />
        ) : null}
      </div>
    </>
  );
}

function Result({ r }: { r: Extract<LayerTestResult, { ok: true }> }) {
  const total = r.details.timingsMs.total;
  return (
    <section className="mt-6" aria-labelledby="result-title">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 id="result-title" className="text-sm font-semibold">Result</h2>
        <VerdictBadge verdict={r.verdict.toUpperCase() as Verdict} />
        <span className="text-sm">{r.riskScore} <span className="text-ink-muted">/ 100 risk</span></span>
        {total !== undefined ? <span className="text-sm text-ink-muted">{formatMs(total)}</span> : null}
      </div>
      <div className="mt-3">
        <LayerBars details={r.details} finalScore={r.riskScore} flagAt={r.flagAt} blockAt={r.blockAt} />
      </div>
      <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-xs">
        <dt className="text-ink-muted">Categories</dt>
        <dd className="font-mono break-words">{r.categories.join(", ") || "none"}</dd>
        <dt className="text-ink-muted">Matched rules</dt>
        <dd className="font-mono break-words">{r.details.matchedRuleIds.join(", ") || "none"}</dd>
        <dt className="text-ink-muted">Closest known attack</dt>
        <dd>{r.details.topSimilarity === null ? "–" : `similarity ${r.details.topSimilarity.toFixed(3)}`}</dd>
        {r.details.judgeLabel ? (
          <>
            <dt className="text-ink-muted">Judge</dt>
            <dd>said “{r.details.judgeLabel}”</dd>
          </>
        ) : null}
        {r.redactedPrompt ? (
          <>
            <dt className="text-ink-muted">Redacted prompt</dt>
            <dd className="font-mono break-words">{r.redactedPrompt}</dd>
          </>
        ) : null}
      </dl>
      {r.everyLayer ? (
        <p className="mt-3 text-xs text-ink-muted">Every layer was asked, so this score can be higher than the API&apos;s for the same prompt.</p>
      ) : null}
    </section>
  );
}
