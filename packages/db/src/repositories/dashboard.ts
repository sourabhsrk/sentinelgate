import { prisma } from "../client.ts";
import type { Verdict } from "../generated/enums.ts";

export type VerdictCounts = Record<Verdict, number>;

export interface RecentRequest {
  id: string;
  createdAt: Date;
  verdict: Verdict;
  riskScore: number;
  categories: string[];
  promptPreview: string | null;
  latencyMs: number;
  judgeUsed: boolean;
  needsReview: boolean;
}

export interface OrgOverview {
  orgName: string | null;
  last24h: VerdictCounts;
  last7d: VerdictCounts;
  latency7d: { p50: number | null; p95: number | null };
  openReviews: number;
  activeKeys: number;
  recent: RecentRequest[];
}

const emptyCounts = (): VerdictCounts => ({ ALLOW: 0, FLAG: 0, REDACT: 0, BLOCK: 0 });

async function countByVerdict(orgId: string, since: Date): Promise<VerdictCounts> {
  const rows = await prisma.requestLog.groupBy({
    by: ["verdict"],
    where: { orgId, createdAt: { gte: since } },
    _count: { _all: true },
  });
  const counts = emptyCounts();
  for (const r of rows) counts[r.verdict] = r._count._all;
  return counts;
}

/** Everything the dashboard overview needs, in parallel queries. Reads only privacy-safe columns. */
export async function getOrgOverview(orgId: string, now: Date = new Date()): Promise<OrgOverview> {
  const day = new Date(now.getTime() - 24 * 3600_000);
  const week = new Date(now.getTime() - 7 * 24 * 3600_000);
  const [org, last24h, last7d, latency, openReviews, activeKeys, recent] = await Promise.all([
    prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } }),
    countByVerdict(orgId, day),
    countByVerdict(orgId, week),
    prisma.$queryRaw<{ p50: number | null; p95: number | null }[]>`
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY "latencyMs")::float8 AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY "latencyMs")::float8 AS p95
      FROM "RequestLog" WHERE "orgId" = ${orgId} AND "createdAt" >= ${week}`,
    prisma.requestLog.count({ where: { orgId, needsReview: true, reviewedAt: null } }),
    prisma.apiKey.count({ where: { orgId, revokedAt: null } }),
    prisma.requestLog.findMany({
      where: { orgId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true, createdAt: true, verdict: true, riskScore: true, categories: true,
        promptPreview: true, latencyMs: true, judgeUsed: true, needsReview: true,
      },
    }),
  ]);
  return {
    orgName: org?.name ?? null,
    last24h,
    last7d,
    latency7d: { p50: latency[0]?.p50 ?? null, p95: latency[0]?.p95 ?? null },
    openReviews,
    activeKeys,
    recent,
  };
}
