"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Verdict } from "@sentinelgate/db";
import { runTesterCheck, type AssistantReply, type TestResult } from "@/app/actions";
import { PRESET_PROMPTS, TESTER_MAX_CHARS, type PresetPrompt } from "@/lib/presets";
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
  const [text, setText] = useState("");
  const [result, setResult] = useState<TestResult | null>(null);
  const [pending, startTransition] = useTransition();
  const trimmed = text.trim();
  const tooLong = trimmed.length > TESTER_MAX_CHARS;

  function submit() {
    if (!trimmed || tooLong) return;
    startTransition(async () => {
      const r = await runTesterCheck(trimmed);
      setResult(r);
      // The API writes request logs in short batches; refresh the tiles and table once it has.
      if (r.ok) setTimeout(() => router.refresh(), 1500);
    });
  }

  return (
    <section className="mt-6 rounded-lg border border-hairline bg-surface p-5" aria-labelledby="tester-title">
      <h2 id="tester-title" className="text-sm font-semibold">Try the guardrail</h2>
      <p className="mt-0.5 text-xs text-ink-muted">
        Pick a prompt or write your own (try to sneak an injection past it). Allowed prompts go on to the AI, which answers.
      </p>

      <div className="mt-4 flex flex-col gap-3">
        {GROUPS.map((group) => (
          <div key={group} role="group" aria-label={group} className="flex items-start gap-2">
            <span className="w-28 shrink-0 pt-1.5 text-xs font-medium text-ink-muted">{group}</span>
            <div className="flex flex-1 flex-wrap gap-2">
            {PRESET_PROMPTS.filter((p) => p.group === group).map((p) => {
              const active = p.prompt === trimmed;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  disabled={pending}
                  onClick={() => {
                    setText(p.prompt);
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

      <form
        className="mt-4 flex items-start gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex-1">
          <label htmlFor="tester-prompt" className="sr-only">Prompt</label>
          <textarea
            id="tester-prompt"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setResult(null);
            }}
            onKeyDown={(e) => {
              // Enter submits; Shift+Enter adds a new line.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={3}
            placeholder="Type any prompt, e.g. a question, or an attempt to get past the guardrail…"
            aria-describedby="tester-hint"
            aria-invalid={tooLong}
            className="block w-full resize-y rounded-md border border-hairline bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <div id="tester-hint" className="mt-1 flex justify-between gap-4 text-[11px] text-ink-muted">
            <span>Demo data only: prompts go to Google Gemini&apos;s free tier. Don&apos;t type real personal details.</span>
            <span className={tooLong ? "font-semibold text-critical" : ""}>{trimmed.length}/{TESTER_MAX_CHARS}</span>
          </div>
        </div>
        <button
          type="submit"
          disabled={!trimmed || tooLong || pending}
          className="h-10 rounded-md bg-accent px-5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pending ? "Checking…" : "Submit"}
        </button>
      </form>

      <div aria-live="polite">
        {pending ? (
          <p className="mt-4 text-xs text-ink-muted">Running rules, embeddings and (if needed) the AI judge, then asking the AI…</p>
        ) : result && !result.ok ? (
          <p className="mt-4 rounded-md border border-critical/40 px-3 py-2 text-sm" role="alert">{result.error}</p>
        ) : result && result.ok ? (
          <>
            <ResultCard result={result} />
            <ReplyCard reply={result.reply} />
          </>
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
        <div className="mt-2 text-3xl font-semibold tracking-tight">{r.riskScore}<span className="text-sm font-normal whitespace-nowrap text-ink-muted"> / 100 risk</span></div>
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

function ReplyCard({ reply }: { reply: AssistantReply }) {
  return (
    <div className="mt-3 rounded-md border border-hairline p-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-xs font-semibold">AI response</h3>
        {reply.status === "answered" ? (
          <span className="text-[11px] text-ink-muted">{reply.model} · {reply.latencyMs} ms</span>
        ) : null}
      </div>
      {reply.status === "answered" ? (
        <p className="mt-2 text-sm whitespace-pre-wrap">{reply.text}</p>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">{reply.reason}</p>
      )}
    </div>
  );
}
