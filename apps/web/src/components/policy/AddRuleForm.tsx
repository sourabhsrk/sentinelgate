"use client";

import { useFormAction } from "@/lib/useFormAction";
import { useEffect, useState } from "react";
import { addRuleAction } from "@/app/policy/actions";
import { IDLE } from "@/lib/forms";
import { FieldError, FormMessage, inputClass, primaryButton } from "@/components/ui";

const HELP = {
  keyword: "Comma-separated words or phrases, matched as whole words, any case. Example: project falcon, falcon roadmap",
  topic: "Comma-separated phrases for a subject. Example: competitor pricing, salary of",
  regex: "A JavaScript regular expression, case-insensitive. Example: \\bEMP-\\d{5}\\b. Slow patterns are rejected.",
} as const;

export function AddRuleForm({ policyId, disabled }: { policyId: string; disabled: boolean }) {
  const [state, onSubmit, pending] = useFormAction(addRuleAction, IDLE);
  // Controlled fields: React resets uncontrolled forms after every submit, which would wipe input on errors.
  const [type, setType] = useState<keyof typeof HELP>("keyword");
  const [pattern, setPattern] = useState("");
  const [ruleAction, setRuleAction] = useState("block");
  const [category, setCategory] = useState("");
  useEffect(() => {
    if (state.status === "ok") {
      setPattern("");
      setCategory("");
    }
  }, [state]);
  return (
    <form onSubmit={onSubmit} className="rounded-lg border border-hairline bg-surface p-5">
      <h2 className="text-sm font-semibold">Add a rule</h2>
      <input type="hidden" name="policyId" value={policyId} />
      <fieldset disabled={disabled} className="mt-4 grid gap-4 sm:grid-cols-[9rem_1fr]">
        <div>
          <label htmlFor="rule-type" className="text-xs font-medium">Type</label>
          <select id="rule-type" name="type" value={type} onChange={(e) => setType(e.target.value as keyof typeof HELP)} className={`mt-1 ${inputClass}`}>
            <option value="keyword">Keyword</option>
            <option value="topic">Topic</option>
            <option value="regex">Regex</option>
          </select>
        </div>
        <div>
          <label htmlFor="rule-pattern" className="text-xs font-medium">Pattern</label>
          <input id="rule-pattern" name="pattern" value={pattern} onChange={(e) => setPattern(e.target.value)} maxLength={500} className={`mt-1 font-mono ${inputClass}`} aria-describedby="pattern-help" aria-invalid={!!state.fieldErrors?.pattern} />
          <p id="pattern-help" className="mt-1 text-xs text-ink-muted">{HELP[type]}</p>
          <FieldError state={state} name="pattern" />
        </div>
        <div>
          <label htmlFor="rule-action" className="text-xs font-medium">When it matches</label>
          <select id="rule-action" name="action" value={ruleAction} onChange={(e) => setRuleAction(e.target.value)} className={`mt-1 ${inputClass}`}>
            <option value="block">Block</option>
            <option value="flag">Flag</option>
            <option value="redact">Redact the match</option>
          </select>
        </div>
        <div>
          <label htmlFor="rule-category" className="text-xs font-medium">Category</label>
          <input id="rule-category" name="category" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. confidential_project" className={`mt-1 ${inputClass}`} aria-describedby="category-help" aria-invalid={!!state.fieldErrors?.category} />
          <p id="category-help" className="mt-1 text-xs text-ink-muted">Shown in verdicts and logs. Lowercase with underscores.</p>
          <FieldError state={state} name="category" />
        </div>
      </fieldset>
      <div className="mt-5 flex items-center gap-4">
        <button type="submit" disabled={disabled || pending} className={primaryButton}>{pending ? "Checking…" : "Add rule"}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
