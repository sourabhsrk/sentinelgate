// Cyan is the neutral default; red and yellow match the block and flag verdicts, so use them only for those.
const TONE = { accent: "text-accent", critical: "text-critical", warning: "text-warning" };

export function StatTile({ label, value, hint, tone = "accent" }: { label: string; value: string; hint?: string; tone?: keyof typeof TONE }) {
  return (
    <div className="rounded-lg border border-hairline bg-surface p-4">
      <div className="text-xs text-ink-muted">{label}</div>
      <div className={`mt-1 text-3xl font-semibold tracking-tight ${TONE[tone]}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-ink-muted">{hint}</div> : null}
    </div>
  );
}
