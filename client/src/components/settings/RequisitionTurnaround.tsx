import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import {
  TURNAROUND_STAGES, rateStage, type PersonStats, type TurnaroundPeriod,
  type TurnaroundStage, type TurnaroundSummary,
} from "@shared/turnaround";
import { useCompanies } from "@/hooks/useCompanies";
import { Button } from "@/components/ui/button";
import { CardHead, Meter, Pill, SectionHeading, Tile, cardGrid, pillButton } from "./cards";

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
    <Tile>
      <CardHead mark={person.name.charAt(0).toUpperCase()} tone={tone} title={person.name} subtitle={role} />
      <p className="text-base leading-snug text-foreground">
        {before} <strong className="font-extrabold">{duration(stage, value)}</strong> {after}
      </p>
      <Meter percent={fill} tone={tone} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Pill tone={tone}>{word}</Pill>
        <span className="text-xs text-muted-foreground">{plural(person.count, "order")}</span>
      </div>
    </Tile>
  );
}

export default function RequisitionTurnaround() {
  const [period, setPeriod] = useState<TurnaroundPeriod>("90");
  const { companies, activeCompanyId } = useCompanies();
  // Nothing picked means the company you're signed in to.
  const [picked, setPicked] = useState<number | "all" | null>(null);
  const showing = picked ?? activeCompanyId;
  // The signed-in company is listed first.
  const companyOptions = [...companies].sort((a, b) => Number(b.id === activeCompanyId) - Number(a.id === activeCompanyId));
  const showingName = showing === "all" ? "all companies" : companies.find((c) => c.id === showing)?.name ?? "your company";

  const { data, isLoading, isError, refetch } = useQuery<TurnaroundSummary>({
    queryKey: [`/api/dev/requisition-turnaround?period=${period}&company=${picked ?? "current"}`],
    staleTime: 0,
  });

  return (
    <section className="space-y-4" data-testid="section-team-speed">
      <SectionHeading title="How is everyone doing?">
        Showing {showingName}. One card for each person, and a fuller bar is better. Waiting times include evenings and weekends.
      </SectionHeading>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Company">
        {companyOptions.map((c) => (
          <Button
            key={c.id}
            className={`${pillButton} h-auto max-w-full whitespace-normal`}
            variant={showing === c.id ? "default" : "outline"}
            aria-pressed={showing === c.id}
            onClick={() => setPicked(c.id)}
          >
            {c.name}{c.id === activeCompanyId ? " (signed in)" : ""}
          </Button>
        ))}
        <Button
          className={pillButton}
          variant={showing === "all" ? "default" : "outline"}
          aria-pressed={showing === "all"}
          onClick={() => setPicked("all")}
        >
          All companies
        </Button>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Time period">
        {PERIODS.map((p) => (
          <Button
            key={p.value}
            className={pillButton}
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
        <div className={cardGrid}>
          {TURNAROUND_STAGES.flatMap((stage) =>
            data.team[stage].map((person) => <PersonCard key={`${stage}-${person.key}`} stage={stage} person={person} />),
          )}
        </div>
      )}
    </section>
  );
}
