import { prisma } from "../client.ts";
import { countArenaBypasses } from "./arena.ts";
import { countOpenReviews } from "./requestLogs.ts";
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
  /** Last 7 days: how many checks asked the AI judge, and how many of those got no answer (failed closed). */
  judge7d: { used: number; noAnswer: number };
  /** One row per UTC day and verdict that has traffic, last CHART_DAYS days including today. Days without traffic are absent. */
  daily: DailyVerdictCount[];
  /** Most frequent detected categories, last 7 days. */
  topCategories: { category: string; count: number }[];
  recent: RecentRequest[];
}

export interface DailyVerdictCount {
  /** UTC day, YYYY-MM-DD. */
  day: string;
  verdict: Verdict;
  count: number;
}

export const CHART_DAYS = 14;
/** Categories that report a layer outage, not something found in the prompt. */
export const SYSTEM_CATEGORIES = ["judge_timeout", "judge_unavailable", "embedding_unavailable", "guardrail_unavailable"];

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
  const firstDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (CHART_DAYS - 1)));
  const [org, last24h, last7d, latency, logReviews, arenaReviews, judge, daily, topCategories, recent] = await Promise.all([
    prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } }),
    countByVerdict(orgId, day),
    countByVerdict(orgId, week),
    prisma.$queryRaw<{ p50: number | null; p95: number | null }[]>`
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY "latencyMs")::float8 AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY "latencyMs")::float8 AS p95
      FROM "RequestLog" WHERE "orgId" = ${orgId} AND "createdAt" >= ${week}`,
    countOpenReviews(orgId),
    countArenaBypasses(),
    prisma.$queryRaw<{ used: number; noAnswer: number }[]>`
      SELECT count(*) FILTER (WHERE "judgeUsed")::int AS used,
             count(*) FILTER (WHERE "layerScores"->'layers'->>'judge' = 'error')::int AS "noAnswer"
      FROM "RequestLog" WHERE "orgId" = ${orgId} AND "createdAt" >= ${week}`,
    // createdAt is stored in UTC, so days are UTC days.
    prisma.$queryRaw<DailyVerdictCount[]>`
      SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, verdict::text AS verdict, count(*)::int AS count
      FROM "RequestLog" WHERE "orgId" = ${orgId} AND "createdAt" >= ${firstDay}
      GROUP BY 1, 2 ORDER BY 1`,
    prisma.$queryRaw<{ category: string; count: number }[]>`
      SELECT c.category, count(*)::int AS count
      FROM "RequestLog" r, unnest(r.categories) AS c(category)
      WHERE r."orgId" = ${orgId} AND r."createdAt" >= ${week} AND NOT (c.category = ANY(${SYSTEM_CATEGORIES}::text[]))
      GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6`,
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
    openReviews: logReviews + arenaReviews,
    judge7d: judge[0] ?? { used: 0, noAnswer: 0 },
    daily,
    topCategories,
    recent,
  };
}
