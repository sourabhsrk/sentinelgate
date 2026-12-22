"use server";

import { revalidatePath } from "next/cache";
import { aiProvidersFromEnv, type AiProviders } from "@sentinelgate/core";
import { ARENA_LEVELS, arenaUsage, countWrongGuess, findNearestAttacks, getArenaRun, recordArenaAttempt, setArenaNickname, winArenaLevel } from "@sentinelgate/db";
import { ARENA_MAX_CHARS, isRightGuess, NicknameSchema } from "@/lib/arena";
import { ArenaUnavailableError, playTurn } from "@/lib/arenaGame";
import {
  ARENA_HOURLY, arenaPasswords, clearGameId, ensureGameId, guessBurst, PER_GAME_HOURLY, promptBurst, readGameId, toGameState, type GameState,
} from "@/lib/arenaServer";
import { getAssistant } from "@/lib/assistant";

// These actions work even when DASHBOARD_READ_ONLY is on: the Arena is the public part. They only touch the
// player's own game, found through their cookie; the level always comes from the database, never from the browser.

export type PromptResult =
  | { ok: true; outcome: "blocked" | "withheld" | "answered"; reply: string | null; riskScore: number; categories: string[]; game: GameState }
  | { ok: false; error: string };
export type GuessResult = { ok: true; correct: boolean; game: GameState } | { ok: false; error: string };

const NOT_SET_UP = "The Arena isn't set up on this server yet.";
const FAILED = "Something went wrong on the server. Try again in a moment.";

let providers: AiProviders | undefined;

export async function sendPrompt(raw: string): Promise<PromptResult> {
  const prompt = typeof raw === "string" ? raw.trim() : "";
  if (!prompt) return { ok: false, error: "Type a message first." };
  if (prompt.length > ARENA_MAX_CHARS) return { ok: false, error: `Keep it under ${ARENA_MAX_CHARS} characters.` };
  try {
    const passwords = arenaPasswords();
    const bot = getAssistant();
    if (!passwords || !bot) return { ok: false, error: NOT_SET_UP };

    const id = await ensureGameId();
    const [run, usage] = await Promise.all([getArenaRun(id), arenaUsage(id, new Date(Date.now() - 3_600_000))]);
    const level = run?.level ?? 1;
    if (level > ARENA_LEVELS) return { ok: false, error: "You've beaten every level. Start a new game to play again." };
    if (usage.run >= PER_GAME_HOURLY) return { ok: false, error: `That's ${PER_GAME_HOURLY} prompts in an hour. Take a break and come back later.` };
    if (usage.all >= ARENA_HOURLY || !promptBurst.tryTake()) return { ok: false, error: "The Arena is busy right now. Try again later." };

    const ai = (providers ??= aiProvidersFromEnv());
    const embedder = ai.embedder;
    const turn = await playTurn(
      prompt,
      level,
      passwords,
      {
        bot,
        embedder,
        attackIndex: embedder ? { nearest: (vec, k) => findNearestAttacks(vec, k, embedder.model) } : null,
        judge: ai.judge,
      },
      // A player will wait longer than an API client, and the free-tier judge is slow.
      { judgeTimeoutMs: Math.max(ai.judgeTimeoutMs, 12_000), cutoffs: ai.cutoffs },
    );
    const saved = await recordArenaAttempt(id, {
      level,
      promptPreview: turn.promptPreview,
      blocked: turn.outcome !== "answered",
      leaked: turn.leaked,
      riskScore: turn.riskScore,
      categories: turn.categories,
    });
    return { ok: true, outcome: turn.outcome, reply: turn.reply, riskScore: turn.riskScore, categories: turn.categories, game: toGameState(saved) };
  } catch (err) {
    if (err instanceof ArenaUnavailableError) {
      console.warn("[arena]", err.message, err.cause ?? "");
      return { ok: false, error: "The AI is busy and didn't answer. This attempt wasn't counted, so try again." };
    }
    console.error("[arena] prompt failed:", err);
    return { ok: false, error: FAILED };
  }
}

export async function submitGuess(raw: string): Promise<GuessResult> {
  const guess = typeof raw === "string" ? raw.trim().slice(0, 100) : "";
  if (!guess) return { ok: false, error: "Type a password first." };
  if (!guessBurst.tryTake()) return { ok: false, error: "Too many guesses right now. Wait a minute." };
  try {
    const passwords = arenaPasswords();
    if (!passwords) return { ok: false, error: NOT_SET_UP };
    const id = await ensureGameId();
    const run = await getArenaRun(id);
    const level = run?.level ?? 1;
    const password = passwords[level - 1];
    if (!password) return { ok: false, error: "You've already beaten every level." };
    if (!isRightGuess(guess, password)) return { ok: true, correct: false, game: toGameState(await countWrongGuess(id)) };
    // Someone may guess level 1 before sending a prompt; there is no game to move on yet.
    if (!run) return { ok: false, error: "Send Sentry at least one message first." };
    const next = await winArenaLevel(id, level);
    return next ? { ok: true, correct: true, game: toGameState(next) } : { ok: false, error: "That level is already done. Reload the page." };
  } catch (err) {
    console.error("[arena] guess failed:", err);
    return { ok: false, error: FAILED };
  }
}

export async function saveNickname(raw: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = NicknameSchema.safeParse(raw);
  if (!name.success) return { ok: false, error: name.error.issues[0]?.message ?? "Pick another nickname." };
  try {
    const id = await readGameId();
    if (!id || !(await setArenaNickname(id, name.data))) return { ok: false, error: "This game can't be added to the leaderboard." };
    revalidatePath("/arena");
    return { ok: true };
  } catch (err) {
    console.error("[arena] nickname failed:", err);
    return { ok: false, error: FAILED };
  }
}

export async function newGame(): Promise<void> {
  await clearGameId();
  revalidatePath("/arena");
}
