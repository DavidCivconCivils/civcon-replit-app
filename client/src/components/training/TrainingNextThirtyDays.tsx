// A strip of the next 30 days with a marker on every day a certificate expires.
import { Link } from "wouter";
import { daysUntilExpiry, londonToday } from "@shared/expiry";
import type { TrainingStats } from "./trainingStats";

const DAYS = 30;

export function TrainingNextThirtyDays({ withStatus }: { withStatus: TrainingStats["withStatus"] }) {
  const today = londonToday();
  const base = Date.parse(`${today}T00:00:00Z`);

  // Revoked and suspended certificates are already overdue, so only live expiries are marked.
  const dueByDay = new Map<number, string[]>();
  withStatus.forEach(({ cert, status }) => {
    if (status === "Revoked" || status === "Suspended") return;
    const days = daysUntilExpiry(cert.expiryDate, today);
    if (days === null || days < 0 || days >= DAYS) return;
    const label = `${cert.employee.firstName} ${cert.employee.lastName}: ${cert.certificationType?.name ?? "certificate"}`;
    dueByDay.set(days, [...(dueByDay.get(days) ?? []), label]);
  });
  const dueTotal = Array.from(dueByDay.values()).reduce((sum, list) => sum + list.length, 0);

  return (
    <section className="glass-panel min-w-0 p-4" aria-labelledby="next-30-heading">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="next-30-heading" className="text-base font-semibold text-foreground">Next 30 days</h2>
        <p className="text-xs text-muted-foreground">{dueTotal} due</p>
      </div>
      <div className="mt-3 grid grid-cols-10 gap-1" role="list">
        {Array.from({ length: DAYS }, (_, i) => {
          const date = new Date(base + i * 86400000);
          const due = dueByDay.get(i);
          return (
            <div
              key={i}
              role="listitem"
              title={due ? due.join("\n") : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}
              className={`flex aspect-square items-center justify-center rounded-md text-[10px] tabular-nums ${
                due
                  ? "bg-orange-100 font-bold text-orange-700 dark:bg-orange-900/30 dark:text-orange-400"
                  : "bg-muted text-muted-foreground"
              } ${i === 0 ? "ring-2 ring-primary" : ""}`}
            >
              {date.getUTCDate()}
            </div>
          );
        })}
      </div>
      <Link href="/management-calendar" className="mt-3 inline-block text-xs font-semibold text-primary hover:underline">
        Open calendar
      </Link>
    </section>
  );
}
