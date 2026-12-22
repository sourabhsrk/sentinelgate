"use client";

import { useActionState } from "react";
import { deleteRuleAction, toggleRuleAction } from "@/app/policy/actions";
import { IDLE } from "@/lib/forms";
import { quietButton } from "@/components/ui";

export function RuleActions({ id, enabled, disabled }: { id: string; enabled: boolean; disabled: boolean }) {
  const [toggleState, toggle, toggling] = useActionState(toggleRuleAction, IDLE);
  const [deleteState, remove, deleting] = useActionState(deleteRuleAction, IDLE);
  const error = [toggleState, deleteState].find((s) => s.status === "error")?.message;
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <form action={toggle}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="enabled" value={String(!enabled)} />
          <button type="submit" disabled={disabled || toggling} className={quietButton}>{enabled ? "Turn off" : "Turn on"}</button>
        </form>
        <form action={remove} onSubmit={(e) => { if (!confirm("Delete this rule? This can't be undone.")) e.preventDefault(); }}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" disabled={disabled || deleting} className={quietButton}>Delete</button>
        </form>
      </div>
      {error ? <span role="alert" className="text-xs text-critical">{error}</span> : null}
    </div>
  );
}
