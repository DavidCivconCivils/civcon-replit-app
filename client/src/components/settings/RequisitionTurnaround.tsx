import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Timer } from "lucide-react";
import {
  TURNAROUND_STAGES, type StageStats, type TurnaroundGroup, type TurnaroundPeriod,
  type TurnaroundStage, type TurnaroundSummary,
} from "@shared/turnaround";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const PERIODS: { value: TurnaroundPeriod; label: string }[] = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "12 months" },
  { value: "all", label: "All time" },
];

const STAGE_LABELS: Record<TurnaroundStage, string> = {
  leadDays: "Notice before delivery",
  cmHours: "Raised → CM approval",
  fcHours: "CM → FC approval",
  poHours: "FC → PO raised",
};

const number = (v: number) => (Math.round(v * 10) / 10).toLocaleString("en-GB");

function format(stage: TurnaroundStage, value: number | null): string {
  if (value === null) return "—";
  if (stage === "leadDays") return `${number(value)} days`;
  if (value < 1) return `${Math.round(value * 60)} mins`;
  if (value < 48) return `${number(value)} hrs`;
  return `${number(value / 24)} days`;
}

function Cell({ stage, stats }: { stage: TurnaroundStage; stats: StageStats }) {
  return (
    <td className="py-2 pl-3 text-right whitespace-nowrap align-top">
      <div className="font-medium text-foreground">{format(stage, stats.median)}</div>
      {stats.count > 0 && (
        <div className="text-xs text-muted-foreground">avg {format(stage, stats.avg)} · {stats.count}</div>
      )}
    </td>
  );
}

function GroupTable({ title, heading, groups }: { title: string; heading: string; groups: TurnaroundGroup[] }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-2 text-left font-medium">{heading}</th>
              {TURNAROUND_STAGES.map((stage) => (
                <th key={stage} className="py-2 pl-3 text-right font-medium">{STAGE_LABELS[stage]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.key} className="border-b last:border-0">
                <td className="py-2 align-top">{g.name}</td>
                {TURNAROUND_STAGES.map((stage) => <Cell key={stage} stage={stage} stats={g.stages[stage]} />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function RequisitionTurnaround() {
  const [period, setPeriod] = useState<TurnaroundPeriod>("90");
  const { data, isLoading, isError, refetch } = useQuery<TurnaroundSummary>({
    queryKey: [`/api/dev/requisition-turnaround?period=${period}`],
    staleTime: 0,
  });

  return (
    <Card data-testid="card-requisition-turnaround">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Timer className="h-5 w-5" /> Requisition turnaround
        </CardTitle>
        <CardDescription>
          All companies, developers only. Figures are the median, with the average and number of requisitions
          underneath. Times are calendar time, including evenings and weekends.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <Button
              key={p.value}
              size="sm"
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
            <span className="text-destructive">Could not load turnaround times.</span>
            <Button size="sm" variant="outline" onClick={() => refetch()}>Try again</Button>
          </div>
        ) : isLoading || !data ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : !data.overall.total ? (
          <p className="text-sm text-muted-foreground">No requisitions were raised in this period.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {TURNAROUND_STAGES.map((stage) => {
                const s = data.overall.stages[stage];
                return (
                  <div key={stage} className="rounded-md border p-3">
                    <div className="text-xs text-muted-foreground">{STAGE_LABELS[stage]}</div>
                    <div className="text-xl font-bold text-foreground">{format(stage, s.median)}</div>
                    <div className="text-xs text-muted-foreground">avg {format(stage, s.avg)} · {s.count} reqs</div>
                  </div>
                );
              })}
            </div>
            <GroupTable title="By company" heading="Company" groups={data.companies} />
            <GroupTable title="By requester (shortest notice first)" heading="Requester" groups={data.requesters} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
