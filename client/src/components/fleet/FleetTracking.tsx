import { lazy, Suspense, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { MapPin, RefreshCw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { BehaviourTable } from "./BehaviourTable";
import type { LivePosition, TrackingStatus } from "./trackingTypes";

// Leaflet is only loaded when the map is shown.
const TrackingMap = lazy(() => import("./TrackingMap").then((m) => ({ default: m.TrackingMap })));

/** Live map and driver behaviour from RAM Tracking. Renders nothing unless the user may see it and RAM is configured. */
export function FleetTracking() {
  const { can } = usePermissions();
  const { toast } = useToast();
  const allowed = can("vehicles.tracking");
  const [tab, setTab] = useState<"map" | "behaviour">("map");

  const { data: status } = useQuery<TrackingStatus>({ queryKey: ["/api/fleet/tracking/status"], enabled: allowed });
  const active = allowed && !!status?.configured;
  const { data: positions = [], isLoading } = useQuery<LivePosition[]>({
    queryKey: ["/api/fleet/tracking/live"],
    enabled: active && tab === "map",
    refetchInterval: 60_000,
  });

  const sync = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/fleet/tracking/sync")).json() as Promise<{ matched: number; unmatched: string[] }>,
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["/api/fleet/tracking/live"] });
      queryClient.invalidateQueries({ queryKey: ["/api/fleet/tracking/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/vehicles"] });
      toast({
        title: `Synced ${r.matched} vehicle${r.matched === 1 ? "" : "s"}`,
        description: r.unmatched.length ? `Not in CivCon Fleet (by registration): ${r.unmatched.join(", ")}` : undefined,
      });
    },
    onError: (error: unknown) => toast({ title: "Sync failed", description: formatApiError(error, "RAM Tracking sync failed"), variant: "destructive" }),
  });

  if (!active) return null;

  return (
    <Card data-testid="fleet-tracking">
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            <h2 className="font-semibold">Vehicle tracking</h2>
            <span className="text-sm text-muted-foreground">{status?.tracked ?? 0} linked to RAM</span>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant={tab === "map" ? "default" : "outline"} onClick={() => setTab("map")}>Live map</Button>
            <Button size="sm" variant={tab === "behaviour" ? "default" : "outline"} onClick={() => setTab("behaviour")}>Driver behaviour</Button>
            {can("vehicles.manage") && (
              <Button size="sm" variant="outline" onClick={() => sync.mutate()} disabled={sync.isPending}>
                <RefreshCw className={`h-4 w-4 mr-1.5 ${sync.isPending ? "animate-spin" : ""}`} />
                Sync now
              </Button>
            )}
          </div>
        </div>
        {tab === "behaviour" ? (
          <BehaviourTable />
        ) : isLoading ? (
          <Skeleton className="h-[420px] w-full" />
        ) : positions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No vehicle positions yet. Vehicles are matched to RAM by registration; use Sync now to refresh.</p>
        ) : (
          <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
            <TrackingMap positions={positions} />
          </Suspense>
        )}
      </CardContent>
    </Card>
  );
}
