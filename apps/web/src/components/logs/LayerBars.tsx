import { judgeSkipReason, type LayerDetails, type LayerName } from "@/lib/logs";
import { formatMs } from "@/lib/format";

const LABEL: Record<LayerName, { name: string; what: string }> = {
  rules: { name: "Rules", what: "Patterns for PII, secrets, injections and your own rules" },
  embedding: { name: "Embeddings", what: "Similarity to known attacks" },
  judge: { name: "AI judge", what: "An LLM's second opinion" },
};

function statusText(d: LayerDetails, l: LayerName): string | null {
  const s = d.status[l];
  if (s === "skipped") return l === "judge" ? judgeSkipReason(d) : "Skipped: the rules alone already decided";
  if (s === "disabled") return "Turned off (in the policy, or no AI key is set)";
  if (s === "error") return `Failed closed: ${d.errors[l as "embedding" | "judge"] ?? d.judgeFailure ?? "error"}`;
  if (s === "unknown") return "Not recorded";
  return null;
}

/**
 * One bar per layer (0–100) with the policy thresholds marked. One series, so one color;
 * every value is also written out, and the layer that set the final score is named in text.
 */
export function LayerBars({ details, finalScore, flagAt, blockAt }: { details: LayerDetails; finalScore: number; flagAt: number; blockAt: number }) {
  const layers: LayerName[] = ["rules", "embedding", "judge"];
  const decider = finalScore === 0 ? undefined : layers.find((l) => details.scores[l] === finalScore && details.status[l] !== "skipped");
  return (
    <div className="rounded-lg border border-hairline bg-surface p-4">
      <ul className="flex flex-col gap-4">
        {layers.map((l) => {
          const score = details.scores[l];
          const note = statusText(details, l);
          const t = score === null ? undefined : details.timingsMs[l];
          return (
            <li key={l}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>
                  <span className="font-medium">{LABEL[l].name}</span>
                  <span className="ml-2 text-xs text-ink-muted">{LABEL[l].what}</span>
                </span>
                <span className="whitespace-nowrap tabular-nums">
                  {score === null ? "–" : score}
                  <span className="text-xs text-ink-muted"> / 100{t !== undefined ? ` · ${formatMs(t)}` : ""}</span>
                </span>
              </div>
              <div className="relative mt-1.5 h-2.5 rounded-full bg-hairline/60" role="img" aria-label={`${LABEL[l].name}: ${score ?? "no score"} out of 100`}>
                {score ? <div className="h-full rounded-full bg-accent" style={{ width: `${score}%` }} /> : null}
                <Marker at={flagAt} />
                <Marker at={blockAt} />
              </div>
              {note ? <p className="mt-1 text-xs text-ink-muted">{note}</p> : null}
              {l === decider ? <p className="mt-1 text-xs font-medium">Set the final score ({finalScore}): the highest layer wins.</p> : null}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-ink-muted">
        Ticks mark the current policy: flag at {flagAt}, block at {blockAt}. The final score is the maximum of the layers, never an average.
      </p>
    </div>
  );
}

function Marker({ at }: { at: number }) {
  return <span aria-hidden className="absolute -top-1 h-4.5 w-px bg-ink-muted" style={{ left: `${at}%` }} />;
}
