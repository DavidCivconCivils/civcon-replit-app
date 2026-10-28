import { storage } from "./storage";
import { refreshAllVehicleMot } from "./dvsaScheduler";
import { sendExpiredCardAlerts } from "./complianceReminders";
import { listActiveCompanySummaries } from "./companies";
import { runWithCompany } from "./companyContext";

// In-process daily refresh of MOT data and training matrix statuses, plus the
// daily expired-cards alert (sent at most once a day). This runs
// independently of the external cron endpoints (which remain as an extra
// trigger) so the data refreshes every day even if the cron is not firing.
// Both jobs are idempotent, so running alongside the cron is harmless.

const RUN_HOUR_UTC = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
// Large enough that every active vehicle is refreshed, not just those due soon.
const ALL_VEHICLES_WINDOW_DAYS = 36500;

function certStatusFor(expiryDate: string | Date, current: string): string {
  const dbStatus = current?.toLowerCase() || "";
  if (dbStatus === "revoked" || dbStatus === "suspended") return current;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  if (expiry < today) return "expired";
  if (expiry <= new Date(today.getTime() + 30 * DAY_MS)) return "expiring";
  return "valid";
}

export async function refreshTrainingMatrixStatuses(): Promise<number> {
  const certs = await storage.getAllEmployeeCertifications();
  let updated = 0;
  for (const c of certs) {
    if (!c.expiryDate) continue;
    const next = certStatusFor(c.expiryDate, c.status);
    if (next !== c.status) {
      await storage.updateEmployeeCertification(c.id, { status: next });
      updated++;
    }
  }
  console.log(`[DailyRefresh] Training matrix: ${updated} of ${certs.length} certification statuses updated.`);
  return updated;
}

// Runs outside any request, so it refreshes each active company in turn.
export async function runDailyRefresh(): Promise<void> {
  let companies;
  try {
    companies = await listActiveCompanySummaries();
  } catch (err) {
    console.error("[DailyRefresh] Could not list companies:", err);
    return;
  }
  for (const company of companies) {
    await runWithCompany(company.id, () => runDailyRefreshForCompany(company.code));
  }
}

async function runDailyRefreshForCompany(code: string): Promise<void> {
  console.log(`[DailyRefresh] Starting daily MOT + training matrix refresh for ${code}...`);
  try {
    await refreshAllVehicleMot({ onlyExpiringWithinDays: ALL_VEHICLES_WINDOW_DAYS });
  } catch (err) {
    console.error("[DailyRefresh] MOT refresh failed:", err);
  }
  try {
    await refreshTrainingMatrixStatuses();
  } catch (err) {
    console.error("[DailyRefresh] Training matrix refresh failed:", err);
  }
  // Never throws; de-duplicated so it is sent at most once a day.
  await sendExpiredCardAlerts();
}

function msUntilNextRun(): number {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), RUN_HOUR_UTC));
  if (next.getTime() <= now.getTime()) next.setTime(next.getTime() + DAY_MS);
  return next.getTime() - now.getTime();
}

export function startDailyRefresh(): void {
  const schedule = () => {
    setTimeout(async () => {
      await runDailyRefresh();
      schedule();
    }, msUntilNextRun());
  };
  schedule();
  // Catch up on boot so a restart never leaves data a day stale.
  void runDailyRefresh();
  console.log("[DailyRefresh] Scheduled daily at 03:00 UTC (also ran on startup).");
}
