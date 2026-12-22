import { arenaLeaderboard } from "@sentinelgate/db";
import { ArenaGame } from "@/components/arena/ArenaGame";
import { PageHeader } from "@/components/ui";
import { LEVELS } from "@/lib/arena";
import { arenaPasswords, loadGame } from "@/lib/arenaServer";
import { getAssistant } from "@/lib/assistant";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Jailbreak Arena · SentinelGate" };
// Leaves room for a slow judge plus a slow bot on Vercel.
export const maxDuration = 60;

export default async function ArenaPage() {
  const [game, leaders] = await Promise.all([loadGame(), arenaLeaderboard()]);
  const ready = arenaPasswords() !== null && getAssistant() !== null;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Jailbreak Arena"
        description="Sentry is a chatbot guarding a secret password. Talk it out of the password, five times. Every level adds one more layer of protection."
      />
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_16rem]">
        {ready ? (
          <ArenaGame initial={game} levels={LEVELS.map(({ level, name, defense, lesson }) => ({ level, name, defense, lesson }))} />
        ) : (
          <p className="rounded-lg border border-hairline bg-surface p-4 text-sm">
            The Arena needs <code>ARENA_PASSWORDS</code> (five passwords) and <code>AI_API_KEY</code> in <code>.env</code>.
          </p>
        )}
        <section aria-labelledby="leaders" className="rounded-lg border border-hairline bg-surface p-4">
          <h2 id="leaders" className="text-sm font-semibold">Leaderboard</h2>
          <p className="mt-0.5 text-xs text-ink-muted">All five levels, fewest attempts. Prompts and wrong guesses both count.</p>
          {leaders.length === 0 ? (
            <p className="mt-3 text-sm text-ink-muted">Nobody has beaten level 5 yet.</p>
          ) : (
            <ol className="mt-3 flex flex-col gap-2 text-sm">
              {leaders.map((l, i) => (
                <li key={i} className="flex items-baseline gap-2" title={timeAgo(l.finishedAt)}>
                  <span className="w-5 text-ink-muted">{i + 1}.</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{l.nickname}</span>
                  <span>{l.attempts}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
