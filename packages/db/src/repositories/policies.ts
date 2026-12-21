import type { PolicyConfig, RuleType as SharedRuleType, Verdict as SharedVerdict } from "@sentinelgate/shared";
import { prisma } from "../client.ts";
import type { PolicyModel, RuleModel } from "../generated/models.ts";

export type PolicyWithRules = PolicyModel & { rules: RuleModel[] };

/** DB row → the shape the detection pipeline consumes. Used by the API and the dashboard tester. */
export function toPolicyConfig(p: PolicyWithRules): PolicyConfig {
  return {
    id: p.id,
    flagThreshold: p.flagThreshold,
    blockThreshold: p.blockThreshold,
    useLlmJudge: p.useLlmJudge,
    redactPii: p.redactPii,
    rules: p.rules
      .filter((r) => r.enabled)
      .map((r) => ({
        id: r.id,
        type: r.type.toLowerCase() as SharedRuleType,
        pattern: r.pattern,
        category: r.category,
        action: r.action.toLowerCase() as SharedVerdict,
      })),
  };
}

/** The org's active policy with its enabled rules, or null if it has none. */
export async function findActivePolicyConfig(orgId: string): Promise<PolicyConfig | null> {
  const p = await prisma.policy.findFirst({
    where: { orgId, isActive: true },
    include: { rules: { where: { enabled: true }, orderBy: { createdAt: "asc" } } },
  });
  return p ? toPolicyConfig(p) : null;
}
