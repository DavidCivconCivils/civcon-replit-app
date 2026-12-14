import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import {
  TURNAROUND_STAGES, rateStage, type PersonStats, type Rating, type TurnaroundPeriod,
  type TurnaroundStage, type TurnaroundSummary,
} from "@shared/turnaround";
import { Button } from "@/components/ui/button";

const PERIODS: { value: TurnaroundPeriod; label: string }[] = [
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 3 months" },
  { value: "365", label: "Last year" },
  { value: "all", label: "All time" },
];

const STAGES: Record<TurnaroundStage, { role: string; before: string; after: string }> = {
  leadDays: { role: "Ordering", before: "Usually orders", after: "before it is needed" },
  cmHours: { role: "Manager approval", before: "Usually approves in", after: "" },
  fcHours: { role: "Controller approval", before: "Usually approves in", after: "" },
  poHours: { role: "Raising purchase orders", before: "Usually raises the PO in", after: "" },
};

const TONES: Record<Rating["tone"], { soft: string; bar: string }> = {
  good: { soft: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300", bar: "bg-green-500" },
  ok: { soft: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300", bar: "bg-amber-500" },
  slow: { soft: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300", bar: "bg-red-500" },
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function duration(stage: TurnaroundStage, value: number): string {
  if (stage === "leadDays") return plural(Math.round(value), "day");
  if (value < 1) return plural(Math.max(1, Math.round(value * 60)), "minute");
  if (value < 24) return plural(Math.round(value), "hour");
  return plural(Math.round((value / 24) * 10) / 10, "day");
}

function PersonCard({ stage, person }: { stage: TurnaroundStage; person: PersonStats }) {
  const { role, before, after } = STAGES[stage];
  const value = person.median ?? 0;
  const { tone, word, fill } = rateStage(stage, value);
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-5">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl font-extrabold ${TONES[tone].soft}`}>
          {person.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h3 className="break-words text-lg font-extrabold leading-tight text-foreground">{person.name}</h3>
          <p className="text-sm text-muted-foreground">{role}</p>
        </div>
      </div>
      <p className="text-base leading-snug text-foreground">
        {before} <strong className="font-extrabold">{duration(stage, value)}</strong> {after}
      </p>
      <div aria-hidden="true" className="h-3.5 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${TONES[tone].bar}`} style={{ width: `${fill}%` }} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`rounded-full px-3 py-1 text-sm font-extrabold ${TONES[tone].soft}`}>{word}</span>
        <span className="text-xs text-muted-foreground">{plural(person.count, "order")}</span>
      </div>
    </article>
  );
}

export default function RequisitionTurnaround() {
  const [period, setPeriod] = useState<TurnaroundPeriod>("90");
  const { data, isLoading, isError, refetch } = useQuery<TurnaroundSummary>({
    queryKey: [`/api/dev/requisition-turnaround?period=${period}`],
    staleTime: 0,
  });

  return (
    <section className="space-y-4" data-testid="section-team-speed">
      <div>
        <h2 className="text-xl font-extrabold text-foreground">How is everyone doing?</h2>
        <p className="text-sm text-muted-foreground">
          One card for each person, across all companies. A fuller bar is better. Waiting times include evenings and weekends.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <Button
            key={p.value}
            className="min-h-[44px] rounded-full"
            variant={period === p.value ? "default" : "outline"}
            aria-pressed={period === p.value}
            onClick={() => setPeriod(p.value)}
          >
            {p.label}
          </Button>
        ))}
      </div>

      {isError ? (
        <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
          <span className="text-destructive">Could not load team speed.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : isLoading || !data ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : !data.total ? (
        <p className="text-sm text-muted-foreground">Nobody ordered anything in this time.</p>
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr))]">
          {TURNAROUND_STAGES.flatMap((stage) =>
            data.team[stage].map((person) => <PersonCard key={`${stage}-${person.key}`} stage={stage} person={person} />),
          )}
        </div>
      )}
    </section>
  );
}
