"use client";

import { useFormAction } from "@/lib/useFormAction";
import { useState } from "react";
import { saveSettingsAction } from "@/app/policy/actions";
import { IDLE } from "@/lib/forms";
import { FieldError, FormMessage, inputClass, primaryButton } from "@/components/ui";

export interface SettingsValues {
  policyId: string;
  flagThreshold: number;
  blockThreshold: number;
  useLlmJudge: boolean;
  alwaysJudge: boolean;
  redactPii: boolean;
}

export function SettingsForm({ values, disabled }: { values: SettingsValues; disabled: boolean }) {
  const [state, onSubmit, pending] = useFormAction(saveSettingsAction, IDLE);
  // Controlled so a failed save keeps the edits (React resets uncontrolled forms after submit).
  const [flag, setFlag] = useState(String(values.flagThreshold));
  const [block, setBlock] = useState(String(values.blockThreshold));
  const [redact, setRedact] = useState(values.redactPii);
  const [judgeOn, setJudgeOn] = useState(values.useLlmJudge);
  const [always, setAlways] = useState(values.alwaysJudge);
  return (
    <form onSubmit={onSubmit} className="rounded-lg border border-hairline bg-surface p-5">
      <h2 className="text-sm font-semibold">Settings</h2>
      <input type="hidden" name="policyId" value={values.policyId} />
      <fieldset disabled={disabled} className="mt-4 grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="flagThreshold" className="text-xs font-medium">Flag at risk score</label>
            <input id="flagThreshold" name="flagThreshold" type="number" min={1} max={99} value={flag} onChange={(e) => setFlag(e.target.value)} className={`mt-1 ${inputClass}`} aria-describedby="flag-help" />
            <p id="flag-help" className="mt-1 text-xs text-ink-muted">Let through, but marked for review.</p>
            <FieldError state={state} name="flagThreshold" />
          </div>
          <div>
            <label htmlFor="blockThreshold" className="text-xs font-medium">Block at risk score</label>
            <input id="blockThreshold" name="blockThreshold" type="number" min={2} max={100} value={block} onChange={(e) => setBlock(e.target.value)} className={`mt-1 ${inputClass}`} aria-describedby="block-help" />
            <p id="block-help" className="mt-1 text-xs text-ink-muted">Stopped before it reaches the model.</p>
            <FieldError state={state} name="blockThreshold" />
          </div>
        </div>

        <Toggle name="redactPii" checked={redact} onChange={setRedact} label="Redact personal data" help="Emails, phone numbers, cards, Aadhaar and PAN are replaced before the prompt goes on." />
        <Toggle
          name="useLlmJudge"
          checked={judgeOn}
          onChange={setJudgeOn}
          label="Use the AI judge"
          help="An AI model gives a second opinion on prompts the rules and embeddings are unsure about (risk 30–80)."
        />
        <div className={`ml-6 ${judgeOn ? "" : "opacity-50"}`}>
          <Toggle
            name="alwaysJudge"
            checked={judgeOn && always}
            onChange={setAlways}
            disabled={!judgeOn}
            label="Judge every prompt"
            help="Also asks the judge when the cheap layers score a prompt as clearly safe, which catches attacks they don't recognise. Every check gets slower (about 0.5–4 s more) and uses an AI call. If the judge times out, the prompt is flagged, so a slow free-tier model flags harmless prompts too."
          />
        </div>
      </fieldset>
      <div className="mt-5 flex items-center gap-4">
        <button type="submit" disabled={disabled || pending} className={primaryButton}>{pending ? "Saving…" : "Save settings"}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

function Toggle(props: { name: string; label: string; help: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  const id = `toggle-${props.name}`;
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        name={props.name}
        type="checkbox"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.checked)}
        aria-describedby={`${id}-help`}
        className="mt-0.5 size-4 accent-[var(--accent)]"
      />
      <div>
        <label htmlFor={id} className="text-sm font-medium">{props.label}</label>
        <p id={`${id}-help`} className="mt-0.5 max-w-2xl text-xs text-ink-muted">{props.help}</p>
      </div>
    </div>
  );
}
