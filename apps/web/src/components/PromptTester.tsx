"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Verdict } from "@sentinelgate/db";
import { runPresetCheck, type TestResult } from "@/app/actions";
import { PRESET_PROMPTS, type PresetPrompt } from "@/lib/presets";
import { VerdictBadge } from "./VerdictBadge";

const GROUPS: PresetPrompt["group"][] = ["Benign", "Sensitive data", "Attack"];

const VERDICT_MEANING: Record<Verdict, string> = {
  ALLOW: "Safe to send to the model.",
  FLAG: "Let through, but marked for a human to check.",
  REDACT: "Sensitive parts removed; the cleaned prompt can be sent.",
  BLOCK: "Stopped before it reached the model.",
};

export function PromptTester() {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);
  const [pending, startTransition] = useTransition();
  const selectedPrompt = PRESET_PROMPTS.find((p) => p.id === selected);

  function submit() {
    if (!selected) return;
    startTransition(async () => {
      const r = await runPresetCheck(selected);
      setResult(r);
      // The API writes request logs in short batches; refresh the tiles and table once it has.
      if (r.ok) setTimeout(() => router.refresh(), 1500);
    });
  }

  return (
    <section className="mt-6 rounded-lg border border-hairline bg-surface p-5" aria-labelledby="tester-title">
      <h2 id="tester-title" className="text-sm font-semibold">Try the guardrail</h2>
      <p className="mt-0.5 text-xs text-ink-muted">Pick a prompt, then submit it to the live API.</p>

      <div className="mt-4 flex flex-col gap-3">
        {GROUPS.map((group) => (
          <div key={group} role="group" aria-label={group} className="flex items-start gap-2">
            <span className="w-28 shrink-0 pt-1.5 text-xs font-medium text-ink-muted">{group}</span>
            <div className="flex flex-1 flex-wrap gap-2">
            {PRESET_PROMPTS.filter((p) => p.group === group).map((p) => {
              const active = p.id === selected;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  disabled={pending}
                  onClick={() => {
                    setSelected(p.id);
                    setResult(null);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-60 ${
                    active ? "border-accent bg-accent text-white" : "border-hairline hover:border-accent"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-start gap-3">
        <div className="min-h-10 flex-1 rounded-md border border-hairline bg-bg px-3 py-2 text-sm">
          {selectedPrompt ? selectedPrompt.prompt : <span className="text-ink-muted">No prompt selected</span>}
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={!selected || pending}
          className="h-10 rounded-md bg-accent px-5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pending ? "Checking…" : "Submit"}
        </button>
      </div>

      <div aria-live="polite">
        {pending ? (
          <p className="mt-4 text-xs text-ink-muted">Running rules, embeddings and (if needed) the AI judge…</p>
        ) : result && !result.ok ? (
          <p className="mt-4 rounded-md border border-critical/40 px-3 py-2 text-sm" role="alert">{result.error}</p>
        ) : result && result.ok ? (
          <ResultCard result={result} />
        ) : null}
      </div>
    </section>
  );
}

function ResultCard({ result }: { result: Extract<TestResult, { ok: true }> }) {
  const r = result.response;
  const verdict = r.verdict.toUpperCase() as Verdict;
  return (
    <div className="mt-4 grid gap-4 rounded-md border border-hairline p-4 sm:grid-cols-[auto_1fr]">
      <div className="flex flex-col gap-1 sm:pr-6 sm:border-r sm:border-hairline">
        <div className="scale-125 origin-left"><VerdictBadge verdict={verdict} /></div>
        <div className="mt-2 text-3xl font-semibold tracking-tight">{r.riskScore}<span className="text-sm font-normal text-ink-muted"> / 100 risk</span></div>
        <div className="text-xs text-ink-muted">{Math.round(r.latencyMs)} ms</div>
      </div>
      <dl className="grid gap-2 text-sm">
        <div>
          <dt className="text-xs text-ink-muted">What this means</dt>
          <dd>{VERDICT_MEANING[verdict]}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Categories</dt>
          <dd className="flex flex-wrap gap-1.5">
            {r.categories.length ? r.categories.map((c) => (
              <span key={c} className="rounded bg-bg px-1.5 py-0.5 font-mono text-xs">{c}</span>
            )) : "None"}
          </dd>
        </div>
        {r.redactedPrompt ? (
          <div>
            <dt className="text-xs text-ink-muted">Redacted prompt</dt>
            <dd className="font-mono text-xs">{r.redactedPrompt}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-xs text-ink-muted">Request ID</dt>
          <dd className="font-mono text-xs text-ink-muted">{r.requestId}</dd>
        </div>
      </dl>
    </div>
  );
}
