import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import type { BehaviourRow } from "./trackingTypes";

const PERIODS = [{ label: "Yesterday", days: 1 }, { label: "Last 7 days", days: 7 }, { label: "Last 30 days", days: 30 }] as const;

function periodRange(days: number) {
  const to = new Date();
  to.setHours(0, 0, 0, 0);
  const from = new Date(to);
  from.setDate(from.getDate() - days);
  return `from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`;
}

export function BehaviourTable() {
  const [days, setDays] = useState<number>(7);
  const { data, isLoading, error } = useQuery<BehaviourRow[]>({
    queryKey: [`/api/fleet/tracking/behaviour?${periodRange(days)}`],
    staleTime: 5 * 60_000,
  });

  return (
    <div className="space-y-3" data-testid="behaviour-table">
      <div className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <Button key={p.days} size="sm" variant={days === p.days ? "default" : "outline"} onClick={() => setDays(p.days)}>
            {p.label}
          </Button>
        ))}
      </div>
      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : error ? (
        <p className="text-sm text-destructive">Couldn't load driver behaviour. RAM Tracking limits requests, so try again in a minute.</p>
      ) : !data?.length ? (
        <p className="text-sm text-muted-foreground">No tracked vehicles reported in this period.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Vehicle</th>
                <th className="py-2 pr-4 font-medium">Driver</th>
                <th className="py-2 pr-4 font-medium text-right">Speeding events</th>
                <th className="py-2 pr-4 font-medium text-right">Idling events</th>
                <th className="py-2 pr-4 font-medium text-right">Idle min</th>
                <th className="py-2 font-medium text-right">Miles</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.registration} className="border-b last:border-0">
                  <td className="py-2 pr-4 font-mono">{r.registration}</td>
                  <td className="py-2 pr-4">{r.driver ?? "-"}</td>
                  <td className={`py-2 pr-4 text-right ${r.overspeedEvents > 0 ? "text-destructive font-semibold" : ""}`}>{r.overspeedEvents}</td>
                  <td className="py-2 pr-4 text-right">{r.idleEvents}</td>
                  <td className="py-2 pr-4 text-right">{r.idleMinutes}</td>
                  <td className="py-2 text-right">{r.miles}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
