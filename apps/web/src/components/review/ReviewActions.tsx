"use client";

import { useState } from "react";
import { addAsAttackAction, markReviewedAction } from "@/app/review/actions";
import { FieldError, FormMessage, inputClass, primaryButton, quietButton } from "@/components/ui";
import { IDLE } from "@/lib/forms";
import { useFormAction } from "@/lib/useFormAction";

export function ReviewActions(props: { logId: string; source?: "log" | "arena"; hasPreview: boolean; categories: string[]; defaultCategory: string; disabled: boolean }) {
  const [addState, onAdd, adding] = useFormAction(addAsAttackAction, IDLE);
  const [markState, onMark, marking] = useFormAction(markReviewedAction, IDLE);
  const [category, setCategory] = useState(props.defaultCategory);
  const busy = adding || marking || props.disabled;
  const cats = props.categories.includes(category) ? props.categories : [category, ...props.categories];

  // Done: replace the buttons with the outcome, so it stays readable (the card isn't removed until the next visit).
  const done = addState.status === "ok" ? addState : markState.status === "ok" ? markState : null;
  if (done) {
    return (
      <p role="status" className="text-sm">
        <span aria-hidden className="mr-1.5 font-bold">✓</span>
        {done.message}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start gap-3">
        <form onSubmit={onAdd} className="flex flex-wrap items-start gap-2">
          <input type="hidden" name="id" value={props.logId} />
          <input type="hidden" name="source" value={props.source ?? "log"} />
          <div>
            <label htmlFor={`cat-${props.logId}`} className="sr-only">Attack category</label>
            <select
              id={`cat-${props.logId}`}
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={busy || !props.hasPreview}
              className={`${inputClass} w-52 py-1.5`}
            >
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <FieldError state={addState} name="category" />
          </div>
          <button type="submit" disabled={busy || !props.hasPreview} className={`${primaryButton} py-1.5`}>
            {adding ? "Adding…" : "Add as attack pattern"}
          </button>
        </form>
        <form onSubmit={onMark}>
          <input type="hidden" name="id" value={props.logId} />
          <input type="hidden" name="source" value={props.source ?? "log"} />
          <button type="submit" disabled={busy} className={`${quietButton} py-2`}>
            {marking ? "Saving…" : "Harmless: mark reviewed"}
          </button>
        </form>
      </div>
      <FormMessage state={addState.message ? addState : markState} />
    </div>
  );
}
