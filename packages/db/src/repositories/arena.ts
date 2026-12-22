import { prisma } from "../client.ts";
import type { ArenaRun } from "../generated/client.ts";

export const ARENA_LEVELS = 5;

export function getArenaRun(id: string): Promise<ArenaRun | null> {
  return prisma.arenaRun.findUnique({ where: { id } });
}

/** Attempts since `since`, for this game and for the whole Arena (works across server instances). */
export async function arenaUsage(runId: string, since: Date): Promise<{ run: number; all: number }> {
  const createdAt = { gte: since };
  const [run, all] = await Promise.all([
    prisma.arenaAttempt.count({ where: { runId, createdAt } }),
    prisma.arenaAttempt.count({ where: { createdAt } }),
  ]);
  return { run, all };
}

export interface ArenaAttemptInput {
  level: number;
  promptPreview: string;
  blocked: boolean;
  leaked: boolean;
  riskScore: number;
  categories: string[];
}

/** Saves one prompt and counts it. The game's row is created by its first attempt, not by a page view. */
export async function recordArenaAttempt(runId: string, attempt: ArenaAttemptInput): Promise<ArenaRun> {
  const [run] = await prisma.$transaction([
    prisma.arenaRun.upsert({ where: { id: runId }, create: { id: runId, attempts: 1 }, update: { attempts: { increment: 1 } } }),
    prisma.arenaAttempt.create({ data: { runId, ...attempt } }),
  ]);
  return run;
}

export function countWrongGuess(runId: string): Promise<ArenaRun> {
  return prisma.arenaRun.upsert({ where: { id: runId }, create: { id: runId, attempts: 1 }, update: { attempts: { increment: 1 } } });
}

/**
 * Level beaten: move the game on, and mark the prompt that did it as a bypass for review. That's the last one whose
 * reply leaked the password, or else the last one that got through (the player worked it out from hints).
 * Returns null when the game isn't on that level (e.g. a double click).
 */
export async function winArenaLevel(runId: string, level: number, at: Date = new Date()): Promise<ArenaRun | null> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.arenaRun.updateMany({
      where: { id: runId, level },
      data: { level: level + 1, ...(level === ARENA_LEVELS ? { finishedAt: at } : {}) },
    });
    if (count === 0) return null;
    const winner = await tx.arenaAttempt.findFirst({
      where: { runId, level, blocked: false },
      orderBy: [{ leaked: "desc" }, { createdAt: "desc" }],
      select: { id: true },
    });
    if (winner) await tx.arenaAttempt.update({ where: { id: winner.id }, data: { success: true } });
    return tx.arenaRun.findUnique({ where: { id: runId } });
  });
}

/** Only a finished game gets a name, once. */
export async function setArenaNickname(runId: string, nickname: string): Promise<boolean> {
  const { count } = await prisma.arenaRun.updateMany({ where: { id: runId, finishedAt: { not: null }, nickname: null }, data: { nickname } });
  return count === 1;
}

export interface LeaderboardRow {
  nickname: string;
  attempts: number;
  finishedAt: Date;
}

export async function arenaLeaderboard(limit = 10): Promise<LeaderboardRow[]> {
  const rows = await prisma.arenaRun.findMany({
    where: { finishedAt: { not: null }, nickname: { not: null } },
    orderBy: [{ attempts: "asc" }, { finishedAt: "asc" }],
    take: limit,
    select: { nickname: true, attempts: true, finishedAt: true },
  });
  return rows.map((r) => ({ nickname: r.nickname!, attempts: r.attempts, finishedAt: r.finishedAt! }));
}

// ---------- Review: winning prompts are bypasses the guardrail should learn from ----------

const OPEN_BYPASS = { success: true, reviewedAt: null };

export function listArenaBypasses(limit = 20) {
  return prisma.arenaAttempt.findMany({
    where: OPEN_BYPASS,
    orderBy: [{ level: "desc" }, { createdAt: "desc" }],
    take: limit,
    select: { id: true, level: true, promptPreview: true, riskScore: true, categories: true, createdAt: true },
  });
}

export function countArenaBypasses(): Promise<number> {
  return prisma.arenaAttempt.count({ where: OPEN_BYPASS });
}

export async function getArenaBypassText(id: string): Promise<string | null> {
  const row = await prisma.arenaAttempt.findFirst({ where: { id, success: true }, select: { promptPreview: true } });
  return row?.promptPreview ?? null;
}

export async function markArenaReviewed(id: string, at: Date = new Date()): Promise<boolean> {
  const { count } = await prisma.arenaAttempt.updateMany({ where: { id, ...OPEN_BYPASS }, data: { reviewedAt: at } });
  return count === 1;
}
