"use server";

import { revalidatePath } from "next/cache";
import { checkRulePattern } from "@sentinelgate/core";
import { createRule, deleteRule, setRuleEnabled, updatePolicySettings } from "@sentinelgate/db";
import { fieldErrors, PolicySettingsSchema, RuleSchema, type FormState } from "@/lib/forms";
import { probeRegex } from "@/lib/regexProbe";
import { runWrite } from "@/lib/safeAction";
import { WORKSPACE_ORG_ID } from "@/lib/settings";

const APPLY_NOTE = "The API picks up policy changes within a minute.";

function done(message: string): FormState {
  revalidatePath("/policy");
  return { status: "ok", message };
}

export async function saveSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  return runWrite("save settings", async (): Promise<FormState> => {
    const parsed = PolicySettingsSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };
    const ok = await updatePolicySettings(WORKSPACE_ORG_ID, String(form.get("policyId") ?? ""), parsed.data);
    return ok ? done(`Settings saved. ${APPLY_NOTE}`) : { status: "error", message: "Policy not found. Reload the page." };
  });
}

export async function addRuleAction(_prev: FormState, form: FormData): Promise<FormState> {
  return runWrite("add rule", async (): Promise<FormState> => {
    const parsed = RuleSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };
    const rule = parsed.data;
    // Same static check the pipeline runs, then a timed run for slow patterns static analysis can't see.
    const check = checkRulePattern(rule.type, rule.pattern);
    if (!check.ok) return { status: "error", fieldErrors: { pattern: check.error } };
    if (rule.type === "regex") {
      const probe = await probeRegex(rule.pattern);
      if (!probe.ok) return { status: "error", fieldErrors: { pattern: probe.error } };
    }
    const id = await createRule(WORKSPACE_ORG_ID, String(form.get("policyId") ?? ""), {
      type: rule.type.toUpperCase() as "REGEX" | "KEYWORD" | "TOPIC",
      pattern: rule.pattern,
      category: rule.category,
      action: rule.action.toUpperCase() as "BLOCK" | "FLAG" | "REDACT",
  });
  return id ? done(`Rule added. ${APPLY_NOTE}`) : { status: "error", message: "Policy not found. Reload the page." };
  });
}

export async function toggleRuleAction(_prev: FormState, form: FormData): Promise<FormState> {
  return runWrite("toggle rule", async (): Promise<FormState> => {
    const enabled = form.get("enabled") === "true";
    const ok = await setRuleEnabled(WORKSPACE_ORG_ID, String(form.get("id") ?? ""), enabled);
    return ok ? done(enabled ? "Rule turned on." : "Rule turned off.") : { status: "error", message: "Rule not found." };
  });
}

export async function deleteRuleAction(_prev: FormState, form: FormData): Promise<FormState> {
  return runWrite("delete rule", async (): Promise<FormState> => {
    const ok = await deleteRule(WORKSPACE_ORG_ID, String(form.get("id") ?? ""));
    return ok ? done("Rule deleted.") : { status: "error", message: "Rule not found." };
  });
}
