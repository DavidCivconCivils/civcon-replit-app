import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/usePermissions";
import type { Vehicle } from "@shared/schema";
import { dayRange, todayInputValue, type Journey } from "./trackingTypes";

const clock = (iso: string) => format(new Date(iso), "HH:mm");

/** RAM odometer, last position and a day's journeys for one vehicle. Hidden for vehicles RAM doesn't know. */
export function VehicleTrackingPanel({ vehicle }: { vehicle: Vehicle }) {
  const { can } = usePermissions();
  const [day, setDay] = useState(todayInputValue);
  const allowed = can("vehicles.tracking") && vehicle.ramVehicleId != null;
  const { from, to } = dayRange(day);
  const { data, isLoading, error } = useQuery<Journey[]>({
    queryKey: [`/api/fleet/tracking/${vehicle.id}/journeys?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`],
    enabled: allowed,
    staleTime: 5 * 60_000,
  });
  if (!allowed) return null;

  const mapUrl = vehicle.lastLat != null && vehicle.lastLng != null ? `https://www.google.com/maps?q=${vehicle.lastLat},${vehicle.lastLng}` : null;

  return (
    <Card className="p-4 mb-6" data-testid="vehicle-tracking-panel">
      <h3 className="font-semibold mb-3">Tracking</h3>
      <dl className="grid grid-cols-2 gap-3 text-sm mb-4">
        <div>
          <dt className="text-muted-foreground">Odometer</dt>
          <dd>{vehicle.odometerMiles != null ? `${vehicle.odometerMiles.toLocaleString()} mi` : "-"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Last seen</dt>
          <dd>
            {vehicle.lastSeenAt ? formatDistanceToNow(new Date(vehicle.lastSeenAt), { addSuffix: true }) : "-"}
            {mapUrl && (
              <>
                {" · "}
                <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">map</a>
              </>
            )}
          </dd>
        </div>
        {vehicle.trackedDriver && (
          <div className="col-span-2">
            <dt className="text-muted-foreground">Driver (RAM)</dt>
            <dd>{vehicle.trackedDriver}</dd>
          </div>
        )}
      </dl>
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-medium">Journeys</h4>
        <input
          type="date"
          value={day}
          max={todayInputValue()}
          onChange={(e) => e.target.value && setDay(e.target.value)}
          className="border border-border rounded-md px-2 py-1 text-sm"
          aria-label="Journey date"
        />
      </div>
      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : error ? (
        <p className="text-sm text-destructive">Couldn't load journeys. Try again in a minute.</p>
      ) : !data?.length ? (
        <p className="text-sm text-muted-foreground">No journeys on this day.</p>
      ) : (
        <ul className="space-y-2">
          {data.map((j) => (
            <li key={j.start.time} className="text-sm border-b last:border-0 pb-2">
              <div className="font-medium">{clock(j.start.time)} to {clock(j.end.time)} · {j.miles} mi · {j.durationMinutes} min</div>
              <div className="text-muted-foreground">{j.start.address ?? "Unknown"} to {j.end.address ?? "Unknown"}</div>
              <div className="text-muted-foreground">
                Max {Math.round(j.maxSpeedKph / 1.609344)} mph
                {j.overspeedPoints > 0 && (
                  <span className="text-destructive font-medium"> · {j.overspeedPoints} speeding point{j.overspeedPoints === 1 ? "" : "s"}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
