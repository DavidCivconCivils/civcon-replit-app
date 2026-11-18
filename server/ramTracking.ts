// RAM Tracking telematics client (https://api.qaifn.co.uk, spec at /v2/api-docs).
// RAM allows only 3 requests/minute per endpoint, so every call goes through a cache that
// shares in-flight requests and serves stale data on 429. Never call RAM per page view.
import { storage } from "./storage";

const AUTH_URL = "https://auth.qaifn.co.uk/oauth/token";
const API_URL = "https://api.qaifn.co.uk/api/v1";
const REQUEST_TIMEOUT_MS = 15_000;
export const MAX_JOURNEY_RANGE_DAYS = 7;
const JOURNEY_GAP_MS = 15 * 60_000;
const KM_PER_MILE = 1.609344;

export const TTL = { vehicles: 60_000, history: 10 * 60_000, green: 60 * 60_000 } as const;

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Secrets pasted into Replit often carry stray whitespace/newlines, which makes the OAuth server reject them. */
function ramCreds() {
  const e = process.env;
  const clean = (v: string | undefined) => (v ?? "").trim();
  return {
    clientId: clean(e.RAM_CLIENT_ID),
    clientSecret: clean(e.RAM_CLIENT_SECRET),
    username: clean(e.RAM_USERNAME),
    password: clean(e.RAM_PASSWORD),
  };
}

export function isRamConfigured(): boolean {
  const c = ramCreds();
  return !!(c.clientId && c.clientSecret && c.username && c.password);
}

/** Registrations compare equal regardless of case and spacing. */
export const normaliseReg = (reg: string | null | undefined) => (reg ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** RAM's odometer unit isn't documented; RAM_ODOMETER_UNIT=km converts, anything else is treated as miles. */
export function odometerToMiles(value: number | null | undefined, unit = process.env.RAM_ODOMETER_UNIT): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(unit?.toLowerCase() === "km" ? value / KM_PER_MILE : value);
}

// ---------- HTTP with token + cache ----------

let tokenCache: { token: string; expiresAt: number } | null = null;

export async function getRamToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;
  const { clientId, clientSecret, username, password } = ramCreds();
  if (!clientId || !clientSecret || !username || !password) throw new Error("RAM Tracking credentials not configured");
  const res = await fetch(AUTH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({ grant_type: "password", username, password }).toString(),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    tokenCache = null;
    let detail = "";
    try {
      const raw = await res.text();
      try {
        const j = JSON.parse(raw);
        detail = [j?.error, j?.error_description].filter(Boolean).join(" – ");
      } catch {
        detail = raw;
      }
    } catch {
      /* ignore body read failures */
    }
    detail = detail.replace(/\s+/g, " ").trim().slice(0, 200);
    throw new Error(`RAM token request failed (${res.status}${detail ? `: ${detail}` : ""})`);
  }
  const data = await res.json();
  if (!data?.access_token) throw new Error("RAM token response had no access_token");
  tokenCache = { token: data.access_token, expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return tokenCache.token;
}

const cache = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

export function clearRamCache() {
  cache.clear();
  inflight.clear();
  tokenCache = null;
}

async function request(path: string): Promise<Response> {
  const call = async (token: string) =>
    fetch(API_URL + path, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  let res = await call(await getRamToken());
  if (res.status === 401) res = await call(await getRamToken(true));
  return res;
}

/** GET a RAM path, cached for `ttlMs`. A 429 or network failure serves the last good value if there is one. */
export async function ramGet<T>(path: string, ttlMs: number): Promise<T> {
  const cached = cache.get(path);
  if (cached && Date.now() - cached.at < ttlMs) return cached.data as T;
  const pending = inflight.get(path);
  if (pending) return pending as Promise<T>;

  const run = (async () => {
    try {
      const res = await request(path);
      if (!res.ok) {
        if (cached) return cached.data;
        throw new Error(`RAM Tracking returned ${res.status} for ${path.split("?")[0]}`);
      }
      const data = await res.json();
      cache.set(path, { at: Date.now(), data });
      return data;
    } catch (error) {
      if (cached) return cached.data;
      throw error;
    } finally {
      inflight.delete(path);
    }
  })();
  inflight.set(path, run);
  return run as Promise<T>;
}

// ---------- Types (only the fields we use) ----------

export interface RamVehicle {
  id: number;
  registration?: string;
  odometer?: number;
  vehicle_driver?: { name?: string } | null;
  vehicle_status?: { event_date?: string; last_event?: string; location?: { latitude?: number; longitude?: number } | null } | null;
}
export interface RamHistoryPoint {
  event_date: string;
  event_name?: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  speedKph?: number;
  speedLimitKph?: number;
  odometer?: number;
}
export interface RamGreenData { idleEvents?: number; idleTime?: number; overspeedEvents?: number; totalDistanceMiles?: number }
export interface RamGreenEntry { vehicleRegistration?: string; totalGreenData?: RamGreenData }

const asList = <T>(data: unknown): T[] =>
  Array.isArray(data) ? data : Array.isArray((data as any)?.content) ? (data as any).content : Array.isArray((data as any)?.vehicles) ? (data as any).vehicles : data ? [data as T] : [];

// ---------- Pure helpers ----------

export function toLivePosition(v: RamVehicle) {
  const loc = v.vehicle_status?.location;
  const seen = v.vehicle_status?.event_date ? new Date(v.vehicle_status.event_date) : null;
  return {
    ramVehicleId: v.id,
    registration: v.registration ?? "",
    driver: v.vehicle_driver?.name?.trim() || null,
    lat: typeof loc?.latitude === "number" ? loc.latitude : null,
    lng: typeof loc?.longitude === "number" ? loc.longitude : null,
    lastEvent: v.vehicle_status?.last_event ?? null,
    seenAt: seen && !isNaN(seen.getTime()) ? seen : null,
    odometerMiles: odometerToMiles(v.odometer),
  };
}

function haversineMiles(a: RamHistoryPoint, b: RamHistoryPoint): number {
  if ([a.latitude, a.longitude, b.latitude, b.longitude].some((n) => typeof n !== "number")) return 0;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude! - a.latitude!);
  const dLng = rad(b.longitude! - a.longitude!);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude!)) * Math.cos(rad(b.latitude!)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface Journey {
  start: { time: string; address: string | null; lat: number | null; lng: number | null };
  end: { time: string; address: string | null; lat: number | null; lng: number | null };
  miles: number;
  durationMinutes: number;
  maxSpeedKph: number;
  overspeedPoints: number;
}

/** Groups history points into journeys: a new one starts after ignition off or a 15 minute gap. Stationary blips are dropped. */
export function splitJourneys(points: RamHistoryPoint[]): Journey[] {
  const sorted = points.filter((p) => p.event_date && !isNaN(Date.parse(p.event_date))).sort((a, b) => Date.parse(a.event_date) - Date.parse(b.event_date));
  const groups: RamHistoryPoint[][] = [];
  let current: RamHistoryPoint[] = [];
  let prev: RamHistoryPoint | undefined;
  for (const p of sorted) {
    const gap = prev ? Date.parse(p.event_date) - Date.parse(prev.event_date) : 0;
    const afterOff = !!prev && /ignition\s*off/i.test(prev.event_name ?? "");
    if (current.length && (gap > JOURNEY_GAP_MS || afterOff)) {
      groups.push(current);
      current = [];
    }
    current.push(p);
    prev = p;
  }
  if (current.length) groups.push(current);

  const journeys: Journey[] = [];
  for (const g of groups) {
    if (g.length < 2) continue;
    const first = g[0];
    const last = g[g.length - 1];
    const odoStart = odometerToMiles(first.odometer);
    const odoEnd = odometerToMiles(last.odometer);
    let miles = odoStart != null && odoEnd != null && odoEnd >= odoStart ? odoEnd - odoStart : 0;
    if (!miles) miles = g.slice(1).reduce((sum, p, i) => sum + haversineMiles(g[i], p), 0);
    if (miles < 0.1) continue;
    journeys.push({
      start: { time: first.event_date, address: first.formattedAddress ?? null, lat: first.latitude ?? null, lng: first.longitude ?? null },
      end: { time: last.event_date, address: last.formattedAddress ?? null, lat: last.latitude ?? null, lng: last.longitude ?? null },
      miles: Math.round(miles * 10) / 10,
      durationMinutes: Math.round((Date.parse(last.event_date) - Date.parse(first.event_date)) / 60_000),
      maxSpeedKph: Math.max(0, ...g.map((p) => p.speedKph ?? 0)),
      overspeedPoints: g.filter((p) => (p.speedLimitKph ?? 0) > 0 && (p.speedKph ?? 0) > p.speedLimitKph!).length,
    });
  }
  return journeys;
}

export interface BehaviourRow { registration: string; driver: string | null; overspeedEvents: number; idleEvents: number; idleMinutes: number; miles: number }

/** One row per vehicle, worst first. RAM's idleTime unit isn't documented; it is treated as minutes. */
export function summariseBehaviour(entries: RamGreenEntry[], driverByReg: Map<string, string | null> = new Map()): BehaviourRow[] {
  return entries
    .filter((e) => e.vehicleRegistration)
    .map((e) => ({
      registration: e.vehicleRegistration!,
      driver: driverByReg.get(normaliseReg(e.vehicleRegistration)) ?? null,
      overspeedEvents: e.totalGreenData?.overspeedEvents ?? 0,
      idleEvents: e.totalGreenData?.idleEvents ?? 0,
      idleMinutes: Math.round(e.totalGreenData?.idleTime ?? 0),
      miles: Math.round((e.totalGreenData?.totalDistanceMiles ?? 0) * 10) / 10,
    }))
    .sort((a, b) => b.overspeedEvents - a.overspeedEvents || b.idleMinutes - a.idleMinutes);
}

/** Validates a journey/report range: both dates valid, to after from, at most `maxDays` long. */
export function parseRange(from: unknown, to: unknown, maxDays = MAX_JOURNEY_RANGE_DAYS): { from: Date; to: Date } | { error: string } {
  const f = new Date(String(from));
  const t = new Date(String(to));
  if (isNaN(f.getTime()) || isNaN(t.getTime())) return { error: "from and to must be valid dates" };
  if (t <= f) return { error: "to must be after from" };
  if (t.getTime() - f.getTime() > maxDays * 86_400_000) return { error: `Range can be at most ${maxDays} days` };
  return { from: f, to: t };
}

// ---------- Data access ----------

export async function fetchJourneys(ramVehicleId: number, from: Date, to: Date): Promise<Journey[]> {
  const data = await ramGet<{ history?: RamHistoryPoint[] }>(`/history/${ramVehicleId}/${encodeURIComponent(from.toISOString())}/${encodeURIComponent(to.toISOString())}`, TTL.history);
  return splitJourneys(data?.history ?? []);
}

/** Green report pages (max 3 per call, because of RAM's rate limit). */
export async function fetchGreenReport(from: Date, to: Date): Promise<RamGreenEntry[]> {
  const entries: RamGreenEntry[] = [];
  for (let page = 0; page < 3; page++) {
    const qs = `from=${encodeURIComponent(from.toISOString().slice(0, 10))}&to=${encodeURIComponent(to.toISOString().slice(0, 10))}&page=${page}`;
    const data = await ramGet<{ metadata?: { totalPages?: number }; vehicles?: RamGreenEntry[] }>(`/vehicle/for-account/green-report?${qs}`, TTL.green);
    entries.push(...(data?.vehicles ?? []));
    if (page + 1 >= (data?.metadata?.totalPages ?? 1)) break;
  }
  return entries;
}

export interface RamSyncResult { ok: boolean; skipped?: "not_configured"; matched: number; unmatched: string[]; error?: string }

/** Copies RAM position, driver and odometer onto this company's vehicles, matched by registration. */
export async function syncRamVehicles(): Promise<RamSyncResult> {
  if (!isRamConfigured()) return { ok: true, skipped: "not_configured", matched: 0, unmatched: [] };
  try {
    const ram = asList<RamVehicle>(await ramGet("/vehicle/for-account", TTL.vehicles)).filter((v) => v?.registration);
    const ours = new Map((await storage.getVehicles()).map((v) => [normaliseReg(v.registration), v]));
    const unmatched: string[] = [];
    let matched = 0;
    for (const rv of ram) {
      const vehicle = ours.get(normaliseReg(rv.registration));
      if (!vehicle) {
        unmatched.push(rv.registration!);
        continue;
      }
      const p = toLivePosition(rv);
      await storage.updateVehicleTracking(vehicle.id, {
        ramVehicleId: p.ramVehicleId,
        trackedDriver: p.driver,
        lastLat: p.lat,
        lastLng: p.lng,
        lastEvent: p.lastEvent,
        lastSeenAt: p.seenAt,
        odometerMiles: p.odometerMiles,
        odometerUpdatedAt: new Date(),
      });
      matched++;
    }
    return { ok: true, matched, unmatched };
  } catch (error) {
    console.error("[RAM] sync failed:", errorMessage(error));
    return { ok: false, matched: 0, unmatched: [], error: errorMessage(error) };
  }
}
