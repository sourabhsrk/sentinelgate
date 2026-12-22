"use client";

import { PRESET_PROMPTS, TESTER_MAX_CHARS, type PresetPrompt } from "@/lib/presets";

const GROUPS: PresetPrompt["group"][] = ["Benign", "Sensitive data", "Attack"];

/** Preset buttons plus an editable prompt, shared by the Overview tester and the Live tester. */
export function PromptBox({ text, onText, pending, submitLabel, onSubmit }: {
  text: string;
  onText: (text: string) => void;
  pending: boolean;
  submitLabel: string;
  onSubmit: (prompt: string) => void;
}) {
  const trimmed = text.trim();
  const tooLong = trimmed.length > TESTER_MAX_CHARS;

  function submit() {
    if (trimmed && !tooLong && !pending) onSubmit(trimmed);
  }

  return (
    <>
      <div className="flex flex-col gap-3">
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
                  onClick={() => onText(p.prompt)}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-60 ${
                    active ? "border-accent bg-accent text-on-accent" : "border-hairline hover:border-accent"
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
            onChange={(e) => onText(e.target.value)}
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
          className="h-10 rounded-md bg-accent px-5 whitespace-nowrap text-sm font-medium text-on-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pending ? "Checking…" : submitLabel}
        </button>
      </form>
    </>
  );
}
