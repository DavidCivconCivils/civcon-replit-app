// Share of certificates in date for each certification type, weakest first.
import type { TrainingStats } from "./trainingStats";

export function TrainingCoverage({ coverage }: { coverage: TrainingStats["coverage"] }) {
  return (
    <section className="glass-panel min-w-0" aria-labelledby="coverage-heading">
      <div className="px-4 py-3 border-b border-border/60">
        <h2 id="coverage-heading" className="text-base font-semibold text-foreground">Coverage by certification</h2>
        <p className="text-xs text-muted-foreground">Weakest first</p>
      </div>
      {coverage.length === 0 ? (
        <p className="px-4 py-8 text-sm text-center text-muted-foreground">No certificates recorded yet.</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {coverage.map(({ type, total, ok }) => {
            const pct = Math.round((ok / total) * 100);
            const bar = pct === 100 ? "bg-green-600" : pct >= 80 ? "bg-amber-500" : "bg-red-600";
            return (
              <li key={type.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-medium text-foreground truncate">{type.name}</p>
                  <p className="text-xs text-muted-foreground shrink-0">{ok}/{total} in date</p>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${type.name} in date`}>
                  <div className={`h-full ${bar}`} style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
