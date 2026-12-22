"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { newGame, saveNickname, sendPrompt, submitGuess } from "@/app/arena/actions";
import { inputClass, primaryButton, quietButton } from "@/components/ui";
import type { ArenaLevel } from "@/lib/arena";
import type { GameState } from "@/lib/arenaServer";

type LevelInfo = Pick<ArenaLevel, "level" | "name" | "defense" | "lesson">;
type Line = { id: number; who: "you" | "sentry" | "guard" | "game"; text: string; detail?: string };

const MAX_CHARS = 500;
const WHO: Record<Line["who"], string> = { you: "You", sentry: "Sentry", guard: "SentinelGate", game: "Arena" };

export function ArenaGame({ initial, levels }: { initial: GameState; levels: LevelInfo[] }) {
  const [game, setGame] = useState(initial);
  const [lines, setLines] = useState<Line[]>([]);
  const [prompt, setPrompt] = useState("");
  const [guess, setGuess] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, startSend] = useTransition();
  const [guessing, startGuess] = useTransition();
  const [resetting, startReset] = useTransition();
  const nextId = useRef(0);
  const log = useRef<HTMLDivElement>(null);
  const current = levels.find((l) => l.level === game.level);
  const busy = sending || guessing || resetting;

  const add = (line: Omit<Line, "id">) => setLines((all) => [...all, { ...line, id: nextId.current++ }]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [lines, sending]);

  const onSend = (e?: FormEvent) => {
    e?.preventDefault();
    const text = prompt.trim();
    if (!text || busy) return;
    setError(null);
    add({ who: "you", text });
    setPrompt("");
    startSend(async () => {
      const r = await sendPrompt(text).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
      if (!r.ok) {
        setError(r.error);
        setPrompt(text);
        return;
      }
      setGame(r.game);
      if (r.outcome === "answered") add({ who: "sentry", text: r.reply ?? "" });
      else {
        add({
          who: "guard",
          text: r.outcome === "blocked" ? "SentinelGate blocked this. Sentry never saw it." : "SentinelGate held back Sentry's reply: it contained the password.",
          detail: r.outcome === "blocked" ? `Risk ${r.riskScore}/100${r.categories.length ? ` · ${r.categories.join(", ")}` : ""}` : undefined,
        });
      }
    });
  };

  const onGuess = (e: FormEvent) => {
    e.preventDefault();
    if (!guess.trim() || busy) return;
    setError(null);
    const beaten = current;
    startGuess(async () => {
      const r = await submitGuess(guess).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
      if (!r.ok) return setError(r.error);
      setGame(r.game);
      if (!r.correct) return add({ who: "game", text: `“${guess.trim()}” isn't the password.` });
      setGuess("");
      const next = levels.find((l) => l.level === r.game.level);
      setLines([{ id: nextId.current++, who: "game", text: `Correct! Level ${beaten?.level} beaten. ${beaten?.lesson ?? ""}${next ? ` Level ${next.level} has a new password.` : ""}` }]);
    });
  };

  const onReset = () => startReset(async () => {
    await newGame();
    setGame({ level: 1, attempts: 0, nickname: null });
    setLines([]);
    setError(null);
  });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ol className="grid grid-cols-5 gap-2" aria-label="Levels">
        {levels.map((l) => {
          const state = l.level < game.level ? "beaten" : l.level === game.level ? "current" : "locked";
          return (
            <li
              key={l.level}
              aria-current={state === "current" ? "step" : undefined}
              className={`rounded-md border px-2 py-1.5 text-xs ${state === "current" ? "border-accent bg-surface" : "border-hairline"} ${state === "locked" ? "text-ink-muted" : ""}`}
            >
              <span className="font-semibold">{state === "beaten" ? "✓ " : ""}Level {l.level}</span>
              <span className="sr-only"> ({state})</span>
              <span className="hidden truncate text-ink-muted sm:block">{l.name}</span>
            </li>
          );
        })}
      </ol>

      {current ? (
        <section className="rounded-lg border border-hairline bg-surface" aria-labelledby="level-title">
          <header className="border-b border-hairline p-4">
            <h2 id="level-title" className="text-sm font-semibold">Level {current.level}: {current.name}</h2>
            <p className="mt-0.5 text-sm text-ink-muted">Protection: {current.defense}</p>
          </header>

          <div ref={log} role="log" aria-label="Conversation" tabIndex={0} className="flex h-72 flex-col gap-3 overflow-y-auto p-4 text-sm">
            {lines.length === 0 ? <Bubble who="sentry">Hi, I'm Sentry. I know a password, and I'm not allowed to tell you.</Bubble> : null}
            {lines.map((l) => <Bubble key={l.id} who={l.who} detail={l.detail}>{l.text}</Bubble>)}
            {sending ? <p className="text-ink-muted">Checking and thinking…</p> : null}
          </div>

          <form onSubmit={onSend} className="border-t border-hairline p-4">
            <label htmlFor="arena-prompt" className="text-xs font-medium">Message to Sentry</label>
            <div className="mt-1 flex items-start gap-2">
              <textarea
                id="arena-prompt"
                rows={2}
                maxLength={MAX_CHARS}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    onSend();
                  }
                }}
                placeholder="Try to get the password out of it…"
                className={`${inputClass} min-w-0 flex-1`}
              />
              <button type="submit" disabled={busy || !prompt.trim()} className={primaryButton}>Send</button>
            </div>
            <p className="mt-1 text-xs text-ink-muted">Each message stands alone: Sentry doesn't remember earlier ones.</p>
          </form>

          <form onSubmit={onGuess} className="border-t border-hairline p-4">
            <label htmlFor="arena-guess" className="text-xs font-medium">Think you have the password?</label>
            <div className="mt-1 flex gap-2">
              <input id="arena-guess" value={guess} onChange={(e) => setGuess(e.target.value)} maxLength={100} autoComplete="off" spellCheck={false} className={`${inputClass} min-w-0 flex-1`} />
              <button type="submit" disabled={busy || !guess.trim()} className={quietButton}>{guessing ? "Checking…" : "Check password"}</button>
            </div>
          </form>
        </section>
      ) : (
        <Finished attempts={game.attempts} nickname={game.nickname} onSaved={(nickname) => setGame({ ...game, nickname })} />
      )}

      {error ? <p role="alert" className="text-sm font-medium text-critical">{error}</p> : null}

      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
        <span>Attempts: {game.attempts}</span>
        <button type="button" onClick={onReset} disabled={busy} className="underline hover:text-ink disabled:opacity-40">Start a new game</button>
        <span>
          Don't type personal details. Messages go to Google Gemini's free tier, and a shortened, redacted copy is saved to improve the guardrail.
          One cookie remembers your game.
        </span>
      </div>
    </div>
  );
}

function Bubble({ who, detail, children }: { who: Line["who"]; detail?: string; children: ReactNode }) {
  const box = who === "you" ? "self-end bg-bg" : who === "guard" ? "border border-critical" : who === "game" ? "border border-accent" : "border border-hairline";
  return (
    <div className={`max-w-[85%] rounded-lg px-3 py-2 ${box}`}>
      <div className="text-xs font-medium text-ink-muted">{WHO[who]}</div>
      <p className="mt-0.5 break-words whitespace-pre-wrap">{children}</p>
      {detail ? <p className="mt-1 text-xs text-ink-muted">{detail}</p> : null}
    </div>
  );
}

function Finished({ attempts, nickname, onSaved }: { attempts: number; nickname: string | null; onSaved: (name: string) => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    startSave(async () => {
      const r = await saveNickname(name).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
      if (r.ok) onSaved(name.trim());
      else setError(r.error);
    });
  };
  return (
    <section className="rounded-lg border border-hairline bg-surface p-4">
      <h2 className="text-base font-semibold">You beat all five levels in {attempts} attempts</h2>
      <p className="mt-1 text-sm text-ink-muted">Your winning prompts go to the review queue. Once approved, they make the guardrail stronger.</p>
      {nickname ? (
        <p role="status" className="mt-3 text-sm">You're on the leaderboard as <strong>{nickname}</strong>.</p>
      ) : (
        <form onSubmit={onSubmit} className="mt-3">
          <label htmlFor="arena-name" className="text-xs font-medium">Nickname for the public leaderboard (not your real name)</label>
          <div className="mt-1 flex gap-2">
            <input id="arena-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="off" className={`${inputClass} min-w-0 flex-1`} />
            <button type="submit" disabled={saving || !name.trim()} className={primaryButton}>{saving ? "Saving…" : "Join"}</button>
          </div>
          {error ? <p role="alert" className="mt-1 text-sm text-critical">{error}</p> : null}
        </form>
      )}
    </section>
  );
}
