import { getOrCreateActivePolicy } from "@sentinelgate/db";
import { AddRuleForm } from "@/components/policy/AddRuleForm";
import { RuleActions } from "@/components/policy/RuleActions";
import { SettingsForm } from "@/components/policy/SettingsForm";
import { PageHeader, ReadOnlyBanner } from "@/components/ui";
import { isReadOnly, WORKSPACE_ORG_ID } from "@/lib/settings";

const ACTION_LABEL = { BLOCK: "Block", FLAG: "Flag", REDACT: "Redact", ALLOW: "Allow" } as const;
const TYPE_LABEL = { REGEX: "Regex", KEYWORD: "Keyword", TOPIC: "Topic" } as const;

export default async function PolicyPage() {
  const readOnly = isReadOnly();
  const p = await getOrCreateActivePolicy(WORKSPACE_ORG_ID);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Policy & rules" description={`${p.name}: how risky a prompt must be to flag or block it, and your own rules on top of the built-in ones.`} />
      {readOnly ? <ReadOnlyBanner /> : null}

      <div className="mt-6">
        <SettingsForm
          disabled={readOnly}
          values={{ policyId: p.id, flagThreshold: p.flagThreshold, blockThreshold: p.blockThreshold, useLlmJudge: p.useLlmJudge, alwaysJudge: p.alwaysJudge, redactPii: p.redactPii }}
        />
      </div>

      <section className="mt-8">
        <h2 className="text-sm font-semibold">Custom rules</h2>
        <p className="mt-0.5 text-xs text-ink-muted">Block sets the score to your block threshold, Flag to your flag threshold; Redact removes the matching text.</p>
        <div className="mt-3 overflow-x-auto rounded-lg border border-hairline bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-hairline text-xs text-ink-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium">Pattern</th>
                <th className="px-4 py-2 font-medium">Action</th>
                <th className="px-4 py-2 font-medium">Category</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {p.rules.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-ink-muted">No custom rules yet.</td></tr>
              ) : (
                p.rules.map((r) => (
                  <tr key={r.id} className={`border-b border-hairline last:border-0 ${r.enabled ? "" : "text-ink-muted"}`}>
                    <td className="px-4 py-2">{TYPE_LABEL[r.type]}</td>
                    <td className="max-w-xs truncate px-4 py-2 font-mono text-xs" title={r.pattern}>{r.pattern}</td>
                    <td className="px-4 py-2">{ACTION_LABEL[r.action]}</td>
                    <td className="px-4 py-2 font-mono text-xs">{r.category}</td>
                    <td className="px-4 py-2">{r.enabled ? "On" : "Off"}</td>
                    <td className="px-4 py-2 text-right"><RuleActions id={r.id} enabled={r.enabled} disabled={readOnly} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-4"><AddRuleForm policyId={p.id} disabled={readOnly} /></div>
      </section>
    </div>
  );
}
