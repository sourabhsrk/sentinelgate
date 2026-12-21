import { DEFAULT_POLICY, type PolicyConfig } from "@sentinelgate/shared";
import type { PolicyRepository, PolicyStore } from "../ports.ts";
import { TtlCache } from "./ttlCache.ts";

export const POLICY_TTL_MS = 60_000;

/** Active policy per org, cached for 60 s. Orgs without one get the default policy. */
export function cachedPolicyStore(repo: PolicyRepository, now: () => number = Date.now): PolicyStore {
  const cache = new TtlCache<PolicyConfig>(10_000, now);
  return {
    getActive: (orgId) =>
      cache.get(orgId, () => POLICY_TTL_MS, async () => (await repo.findActive(orgId)) ?? { ...DEFAULT_POLICY, id: `default:${orgId}` }),
  };
}
