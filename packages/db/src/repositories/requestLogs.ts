import { prisma } from "../client.ts";
import type { Prisma } from "../generated/client.ts";
import type { Verdict } from "../generated/enums.ts";

export type RequestLogInsert = Prisma.RequestLogCreateManyInput;

export async function insertRequestLogs(rows: RequestLogInsert[]): Promise<number> {
  if (!rows.length) return 0;
  const { count } = await prisma.requestLog.createMany({ data: rows, skipDuplicates: true });
  return count;
}

// ---------- Dashboard reads (privacy-safe columns only: never a raw prompt, which isn't stored) ----------

const LIST_COLUMNS = {
  id: true, createdAt: true, verdict: true, riskScore: true, categories: true,
  promptPreview: true, latencyMs: true, judgeUsed: true, needsReview: true, reviewedAt: true,
} satisfies Prisma.RequestLogSelect;

export type RequestLogRow = Prisma.RequestLogGetPayload<{ select: typeof LIST_COLUMNS }>;
export type RequestLogDetail = RequestLogRow & { layerScores: Prisma.JsonValue; promptHash: string };

export interface LogFilter {
  verdict?: Verdict;
  category?: string;
  since?: Date;
}

export interface Page<T> {
  rows: T[];
  total: number;
}

function logWhere(orgId: string, f: LogFilter): Prisma.RequestLogWhereInput {
  return {
    orgId,
    ...(f.verdict ? { verdict: f.verdict } : {}),
    ...(f.category ? { categories: { has: f.category } } : {}),
    ...(f.since ? { createdAt: { gte: f.since } } : {}),
  };
}

export async function listRequestLogs(orgId: string, filter: LogFilter, page: number, pageSize: number): Promise<Page<RequestLogRow>> {
  const where = logWhere(orgId, filter);
  const [rows, total] = await Promise.all([
    prisma.requestLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: LIST_COLUMNS,
    }),
    prisma.requestLog.count({ where }),
  ]);
  return { rows, total };
}

export function getRequestLog(orgId: string, id: string): Promise<RequestLogDetail | null> {
  return prisma.requestLog.findFirst({ where: { id, orgId }, select: { ...LIST_COLUMNS, layerScores: true, promptHash: true } });
}

/** Every category that appears in this org's logs, for the filter dropdown. */
export async function listLogCategories(orgId: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ category: string }[]>`
    SELECT DISTINCT unnest(categories) AS category FROM "RequestLog" WHERE "orgId" = ${orgId} ORDER BY 1`;
  return rows.map((r) => r.category);
}

// ---------- Review queue ----------

/**
 * Open reviews: not yet reviewed, and either the layers disagreed (needsReview: a likely bypass)
 * or the prompt was flagged (let through, marked for review). One definition for the queue and the overview.
 */
export function openReviewWhere(orgId: string): Prisma.RequestLogWhereInput {
  return { orgId, reviewedAt: null, OR: [{ needsReview: true }, { verdict: "FLAG" }] };
}

export async function listOpenReviews(orgId: string, page: number, pageSize: number): Promise<Page<RequestLogDetail>> {
  const where = openReviewWhere(orgId);
  const [rows, total] = await Promise.all([
    prisma.requestLog.findMany({
      where,
      // Likely bypasses first, then newest.
      orderBy: [{ needsReview: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: { ...LIST_COLUMNS, layerScores: true, promptHash: true },
    }),
    prisma.requestLog.count({ where }),
  ]);
  return { rows, total };
}

export function countOpenReviews(orgId: string): Promise<number> {
  return prisma.requestLog.count({ where: openReviewWhere(orgId) });
}

/** Mark one log reviewed. Org-scoped; false when it doesn't exist or was already reviewed. */
export async function markLogReviewed(orgId: string, id: string, at: Date = new Date()): Promise<boolean> {
  const { count } = await prisma.requestLog.updateMany({ where: { id, orgId, reviewedAt: null }, data: { reviewedAt: at } });
  return count === 1;
}
