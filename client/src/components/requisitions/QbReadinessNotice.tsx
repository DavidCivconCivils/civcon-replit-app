// Lists what must be fixed before this order can be approved, and what is worth a look.
import { AlertTriangle } from "lucide-react";
import type { QbReadiness } from "@shared/qbReadiness";

export default function QbReadinessNotice({ readiness, canFixLinks }: { readiness: QbReadiness; canFixLinks: boolean }) {
  if (readiness.blocking.length === 0 && readiness.warnings.length === 0) return null;
  return (
    <div className="grid gap-2 text-sm" data-testid="qb-readiness">
      {readiness.blocking.length > 0 && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3">
          <p className="flex items-center gap-1.5 font-semibold text-destructive">
            <AlertTriangle className="h-4 w-4" /> Needs fixing before this can go ahead
          </p>
          <ul className="mt-1 list-disc pl-5 text-foreground">
            {readiness.blocking.map((m) => <li key={m}>{m}</li>)}
          </ul>
          {!canFixLinks && <p className="mt-1 text-xs text-muted-foreground">Ask Finance to link these in QuickBooks.</p>}
        </div>
      )}
      {readiness.warnings.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
          <p className="font-semibold text-amber-700">Worth a look</p>
          <ul className="mt-1 list-disc pl-5 text-foreground">
            {readiness.warnings.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
