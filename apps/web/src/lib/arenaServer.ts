import "server-only";
import { cookies } from "next/headers";
import { getArenaRun, type ArenaRun } from "@sentinelgate/db";
import { parseArenaPasswords } from "./arena";
import { WindowLimiter } from "./limiter";

const COOKIE = "arena_game";
const GAME_ID = /^[0-9a-f-]{36}$/;

/** Attempts per game per hour (the guide's 20 per IP, without reading IPs), and for the whole Arena. */
export const PER_GAME_HOURLY = Number(process.env.ARENA_MAX_PER_GAME_HOUR || 20);
export const ARENA_HOURLY = Number(process.env.ARENA_MAX_PER_HOUR || 200);

/** Bursts, including attempts that failed and weren't saved. Per server instance. */
export const promptBurst = new WindowLimiter(20, 60_000);
export const guessBurst = new WindowLimiter(60, 60_000);

export const arenaPasswords = () => parseArenaPasswords(process.env.ARENA_PASSWORDS);

/** The cookie holds a random game id and nothing else: it isn't linked to a person or used outside the Arena. */
export async function readGameId(): Promise<string | null> {
  const id = (await cookies()).get(COOKIE)?.value;
  return id && GAME_ID.test(id) ? id : null;
}

export async function ensureGameId(): Promise<string> {
  const existing = await readGameId();
  if (existing) return existing;
  const id = crypto.randomUUID();
  (await cookies()).set(COOKIE, id, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/arena",
    maxAge: 30 * 24 * 3600,
  });
  return id;
}

export async function clearGameId(): Promise<void> {
  (await cookies()).delete({ name: COOKIE, path: "/arena" });
}

export interface GameState {
  /** 1 to 5, or 6 when every level is beaten. */
  level: number;
  attempts: number;
  nickname: string | null;
}

export const toGameState = (run: ArenaRun | null): GameState => ({
  level: run?.level ?? 1,
  attempts: run?.attempts ?? 0,
  nickname: run?.nickname ?? null,
});

export async function loadGame(): Promise<GameState> {
  const id = await readGameId();
  return toGameState(id ? await getArenaRun(id) : null);
}
