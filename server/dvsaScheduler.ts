import { storage } from "./storage";

const MOT_HISTORY_URL = "https://history.mot.api.gov.uk/v1/trade/vehicles/registration/";
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RETRIES = 2;
const THROTTLE_MS = 300;
const DEFAULT_WINDOW_DAYS = 45;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function isDvsaConfigured(): boolean {
  const env = process.env;
  return !!(env.DVSA_TOKEN_URL && env.DVSA_CLIENT_ID && env.DVSA_CLIENT_SECRET && env.DVSA_SCOPE_URL && env.DVSA_API_KEY);
}

export function clampWindowDays(value: unknown): number {
  const n = Number(value);
  if (value === undefined || value === null || value === "" || !Number.isFinite(n)) return DEFAULT_WINDOW_DAYS;
  return Math.min(90, Math.max(1, Math.round(n)));
}

/** Delay before retry `attempt` (1-based); honours Retry-After up to 10s. */
export function dvsaRetryDelayMs(attempt: number, retryAfter?: string | null): number {
  const seconds = Number(retryAfter);
  if (retryAfter && Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds, 10) * 1000;
  return attempt === 1 ? 1000 : 3000;
}

const isRetryableStatus = (status: number) => status === 429 || status >= 500;

// fetch with a timeout, retrying network errors, timeouts, 429 and 5xx (at most MAX_RETRIES times).
async function fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (!isRetryableStatus(res.status) || attempt >= MAX_RETRIES) return res;
      await sleep(dvsaRetryDelayMs(attempt + 1, res.headers.get("retry-after")));
    } catch (error) {
      if (attempt >= MAX_RETRIES) throw error;
      await sleep(dvsaRetryDelayMs(attempt + 1));
    }
  }
}

let tokenCache: { accessToken: string; expiresAt: number } | null = null;

/** OAuth2 client-credentials token for the DVSA API, cached until 60s before expiry. Throws on failure. */
export async function getDvsaToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.accessToken;

  const { DVSA_TOKEN_URL, DVSA_CLIENT_ID, DVSA_CLIENT_SECRET, DVSA_SCOPE_URL } = process.env;
  if (!DVSA_TOKEN_URL || !DVSA_CLIENT_ID || !DVSA_CLIENT_SECRET || !DVSA_SCOPE_URL) {
    throw new Error("DVSA API credentials not configured");
  }

  const res = await fetchWithRetry(DVSA_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: DVSA_CLIENT_ID,
      client_secret: DVSA_CLIENT_SECRET,
      scope: DVSA_SCOPE_URL,
    }).toString(),
  });
  if (!res.ok) {
    tokenCache = null;
    throw new Error(`DVSA token request failed (${res.status})`);
  }
  const data = await res.json();
  if (!data?.access_token) throw new Error("DVSA token response had no access_token");
  tokenCache = { accessToken: data.access_token, expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return tokenCache.accessToken;
}

export type MotHistoryResult =
  | { status: "ok"; vehicle: any }
  | { status: "not_found" }
  | { status: "error"; httpStatus?: number; error: string };

/** MOT history for one registration. Refreshes the token once on 401/403. Never throws. */
export async function fetchMotHistory(registration: string): Promise<MotHistoryResult> {
  try {
    const url = MOT_HISTORY_URL + encodeURIComponent(registration);
    const request = async (token: string) =>
      fetchWithRetry(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, "X-API-Key": process.env.DVSA_API_KEY ?? "", Accept: "application/json" },
      });

    let res = await request(await getDvsaToken());
    if (res.status === 401 || res.status === 403) res = await request(await getDvsaToken(true));

    if (res.status === 404) return { status: "not_found" };
    if (!res.ok) return { status: "error", httpStatus: res.status, error: `DVSA returned ${res.status}` };
    const data = await res.json();
    const vehicle = Array.isArray(data) ? data[0] : data;
    return vehicle ? { status: "ok", vehicle } : { status: "not_found" };
  } catch (error) {
    return { status: "error", error: errorMessage(error) };
  }
}

const toIsoDate = (value: string) => {
  if (!value.includes(".")) return value;
  const [d, m, y] = value.split(".");
  return `${y}-${m}-${d}`; // DD.MM.YYYY -> YYYY-MM-DD
};

const newestFirst = (tests: any[]) =>
  [...tests].sort((a, b) => new Date(b.completedDate || b.expiryDate || 0).getTime() - new Date(a.completedDate || a.expiryDate || 0).getTime());

/** Expiry of the most recent PASSED test (failed tests have no expiry), as YYYY-MM-DD. */
export function latestMotExpiry(motTests: unknown): string | null {
  if (!Array.isArray(motTests) || motTests.length === 0) return null;
  const sorted = newestFirst(motTests);
  const passed = sorted.filter((t) => typeof t.testResult === "string" && t.testResult.toUpperCase() === "PASSED");
  const expiry = passed[0]?.expiryDate ?? sorted[0]?.expiryDate;
  return expiry ? toIsoDate(String(expiry)) : null;
}

type VehicleFallback = {
  registration: string;
  make?: string | null;
  model?: string | null;
  colour?: string | null;
  fuelType?: string | null;
  engineSize?: string | null;
};

/** The cached MOT payload stored in vehicles.motData and returned by /api/vehicles/:id/mot-data. */
export function buildMotPayload(dvsaVehicle: any, vehicle: VehicleFallback) {
  const tests = Array.isArray(dvsaVehicle?.motTests) ? newestFirst(dvsaVehicle.motTests) : [];
  const mileage = tests[0]?.odometerValue ? parseInt(tests[0].odometerValue, 10) : null;
  return {
    registration: dvsaVehicle?.registration || vehicle.registration,
    make: dvsaVehicle?.make || vehicle.make,
    model: dvsaVehicle?.model || vehicle.model,
    colour: dvsaVehicle?.primaryColour || dvsaVehicle?.colour || vehicle.colour || "",
    fuelType: dvsaVehicle?.fuelType || vehicle.fuelType || "",
    engineSize: dvsaVehicle?.engineSize || vehicle.engineSize || "",
    motExpiry: latestMotExpiry(tests),
    latestMileage: Number.isFinite(mileage) ? mileage : null,
    motTests: tests.map((test: any) => ({
      completedDate: test.completedDate || null,
      expiryDate: test.expiryDate || null,
      testResult: test.testResult || "",
      odometerValue: test.odometerValue ? parseInt(test.odometerValue, 10) : null,
      odometerUnit: test.odometerUnit || "mi",
      motTestNumber: test.motTestNumber || "",
      rfrAndComments: test.rfrAndComments || [],
    })),
  };
}

export type DvsaRefreshResult = {
  ok: boolean;
  skipped?: "not_configured";
  error?: string;
  windowDays: number;
  considered: number;
  refreshed: number;
  notFound: number;
  failed: number;
  failures: { vehicleId: number; registration: string; error: string }[];
};

/**
 * Refreshes MOT data for the current company's in-service vehicles (anything not inactive) due within
 * `windowDays` (1-90, default 45), or every one of them when `all` is set.
 */
export async function refreshAllVehicleMot(opts: { onlyExpiringWithinDays?: number; all?: boolean } = {}): Promise<DvsaRefreshResult> {
  const windowDays = clampWindowDays(opts.onlyExpiringWithinDays);
  const result: DvsaRefreshResult = { ok: true, windowDays, considered: 0, refreshed: 0, notFound: 0, failed: 0, failures: [] };

  if (!isDvsaConfigured()) {
    console.log("[DVSA] API credentials not configured — skipping daily refresh.");
    return { ...result, skipped: "not_configured" };
  }

  try {
    const allActive = (await storage.getVehicles()).filter((v) => v.status !== "inactive");
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + windowDays);
    const vehicles = allActive.filter((v) => {
      if (opts.all) return true;
      if (!v.motDate) return true; // never fetched yet
      const expiry = new Date(v.motDate);
      return isNaN(expiry.getTime()) || expiry <= cutoff;
    });
    result.considered = vehicles.length;
    if (vehicles.length === 0) {
      console.log(`[DVSA] No vehicles with MOT due within ${windowDays} days — nothing to refresh.`);
      return result;
    }
    console.log(`[DVSA] Refreshing ${vehicles.length} of ${allActive.length} in-service vehicles.`);

    await getDvsaToken();

    for (const vehicle of vehicles) {
      try {
        const mot = await fetchMotHistory(vehicle.registration);
        if (mot.status === "ok") {
          const payload = buildMotPayload(mot.vehicle, vehicle);
          await storage.updateVehicle(vehicle.id, {
            motData: payload,
            motDataFetchedAt: new Date(),
            fuelType: mot.vehicle.fuelType || vehicle.fuelType,
            engineSize: mot.vehicle.engineSize || vehicle.engineSize,
            colour: mot.vehicle.primaryColour || mot.vehicle.colour || vehicle.colour,
            motDate: payload.motExpiry || vehicle.motDate,
          } as any);
          result.refreshed++;
        } else if (mot.status === "not_found") {
          result.notFound++;
        } else {
          result.failures.push({ vehicleId: vehicle.id, registration: vehicle.registration, error: mot.error });
        }
      } catch (err) {
        result.failures.push({ vehicleId: vehicle.id, registration: vehicle.registration, error: errorMessage(err) });
      } finally {
        await sleep(THROTTLE_MS); // throttle to avoid rate limiting
      }
    }
  } catch (error) {
    console.error("[DVSA] Fatal error during daily refresh:", errorMessage(error));
    result.error = errorMessage(error);
  }

  result.failed = result.failures.length;
  result.ok = !result.error && result.failed === 0;
  for (const f of result.failures) console.error(`[DVSA] ${f.registration}: ${f.error}`);
  console.log(`[DVSA] Refresh complete — ${result.refreshed} updated, ${result.notFound} not found, ${result.failed} failed, ${result.considered} total.`);
  return result;
}

// In-process scheduling removed — trigger via POST /api/internal/cron/dvsa-refresh
// from an external daily cron.
