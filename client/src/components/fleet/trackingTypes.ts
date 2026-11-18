// Shapes returned by /api/fleet/tracking/* (server/routes/ramTracking.ts).
export interface TrackingStatus { configured: boolean; tracked: number; lastSyncAt: string | null }

export interface LivePosition {
  id: number;
  registration: string;
  make: string;
  model: string;
  driver: string | null;
  lat: number;
  lng: number;
  lastEvent: string | null;
  lastSeenAt: string | null;
  odometerMiles: number | null;
}

export interface JourneyEnd { time: string; address: string | null; lat: number | null; lng: number | null }
export interface Journey { start: JourneyEnd; end: JourneyEnd; miles: number; durationMinutes: number; maxSpeedKph: number; overspeedPoints: number }

export interface BehaviourRow { registration: string; driver: string | null; overspeedEvents: number; idleEvents: number; idleMinutes: number; miles: number }

/** Local-midnight bounds, as ISO strings, for a yyyy-mm-dd day. */
export function dayRange(day: string): { from: string; to: string } {
  const [y, m, d] = day.split("-").map(Number);
  return { from: new Date(y, m - 1, d).toISOString(), to: new Date(y, m - 1, d + 1).toISOString() };
}

export const todayInputValue = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};
