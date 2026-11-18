import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { formatDistanceToNow } from "date-fns";
import type { LivePosition } from "./trackingTypes";

function FitBounds({ positions }: { positions: LivePosition[] }) {
  const map = useMap();
  useEffect(() => {
    if (positions.length === 0) return;
    map.fitBounds(positions.map((p) => [p.lat, p.lng] as [number, number]), { padding: [40, 40], maxZoom: 14 });
  }, [map, positions]);
  return null;
}

export function TrackingMap({ positions }: { positions: LivePosition[] }) {
  return (
    <MapContainer center={[54.5, -2.5]} zoom={6} className="h-[420px] w-full rounded-md z-0" data-testid="tracking-map">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <FitBounds positions={positions} />
      {positions.map((p) => (
        <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={9} pathOptions={{ color: "#1d4ed8", fillColor: "#3b82f6", fillOpacity: 0.85 }}>
          <Popup>
            <div className="space-y-0.5 text-sm">
              <div className="font-mono font-semibold">{p.registration}</div>
              <div>{[p.make, p.model].filter(Boolean).join(" ")}</div>
              {p.driver && <div>Driver: {p.driver}</div>}
              {p.lastSeenAt && <div>Last seen {formatDistanceToNow(new Date(p.lastSeenAt), { addSuffix: true })}</div>}
              {p.odometerMiles != null && <div>{p.odometerMiles.toLocaleString()} mi</div>}
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
