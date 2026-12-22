import type { PolicyConfig, RuleType as SharedRuleType, Verdict as SharedVerdict } from "@sentinelgate/shared";
import { prisma } from "../client.ts";
import type { PolicyModel, RuleModel } from "../generated/models.ts";
import type { RuleType, Verdict } from "../generated/enums.ts";

export type PolicyWithRules = PolicyModel & { rules: RuleModel[] };

/** DB row → the shape the detection pipeline consumes. Used by the API and the dashboard tester. */
export function toPolicyConfig(p: PolicyWithRules): PolicyConfig {
  return {
    id: p.id,
    flagThreshold: p.flagThreshold,
    blockThreshold: p.blockThreshold,
    useLlmJudge: p.useLlmJudge,
    alwaysJudge: p.alwaysJudge,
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

// ---- Dashboard policy editing (always scoped by orgId) ----

/** The org's active policy with ALL rules (enabled or not), creating a default one if the org has none. */
export async function getOrCreateActivePolicy(orgId: string): Promise<PolicyWithRules> {
  const include = { rules: { orderBy: { createdAt: "asc" as const } } };
  const existing = await prisma.policy.findFirst({ where: { orgId, isActive: true }, include });
  if (existing) return existing;
  return prisma.policy.create({ data: { orgId, name: "Default policy" }, include });
}

export interface PolicySettingsInput {
  flagThreshold: number;
  blockThreshold: number;
  useLlmJudge: boolean;
  alwaysJudge: boolean;
  redactPii: boolean;
}

export async function updatePolicySettings(orgId: string, policyId: string, data: PolicySettingsInput): Promise<boolean> {
  const { count } = await prisma.policy.updateMany({ where: { id: policyId, orgId }, data });
  return count === 1;
}

export interface RuleInput {
  type: RuleType;
  pattern: string;
  category: string;
  action: Verdict;
}

/** Adds a rule to one of this org's policies. Returns null if the policy isn't the org's. */
export async function createRule(orgId: string, policyId: string, data: RuleInput): Promise<string | null> {
  const policy = await prisma.policy.findFirst({ where: { id: policyId, orgId }, select: { id: true } });
  if (!policy) return null;
  const rule = await prisma.rule.create({ data: { ...data, policyId }, select: { id: true } });
  return rule.id;
}

export async function setRuleEnabled(orgId: string, ruleId: string, enabled: boolean): Promise<boolean> {
  const { count } = await prisma.rule.updateMany({ where: { id: ruleId, policy: { orgId } }, data: { enabled } });
  return count === 1;
}

export async function deleteRule(orgId: string, ruleId: string): Promise<boolean> {
  const { count } = await prisma.rule.deleteMany({ where: { id: ruleId, policy: { orgId } } });
  return count === 1;
}
