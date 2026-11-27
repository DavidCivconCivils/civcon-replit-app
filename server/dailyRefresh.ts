import { storage } from "./storage";
import { refreshAllVehicleMot } from "./dvsaScheduler";
import { sendExpiredCardAlerts } from "./complianceReminders";
import { checkAndSendSubcontractorExpiryReminders } from "./subcontractorReminders";
import { listActiveCompanySummaries } from "./companies";
import { runWithCompany } from "./companyContext";
import { storedCertStatusFor } from "@shared/expiry";
import { claimDaily } from "./dailyClaim";
import { ensureQuickBooksTokenFresh, describeQuickBooksError } from "./quickbooks";

// In-process daily refresh of MOT data and training matrix statuses, plus the
// daily expired-cards alert (sent at most once a day). This runs
// independently of the external cron endpoints (which remain as an extra
// trigger) so the data refreshes every day even if the cron is not firing.
// Both jobs are idempotent, so running alongside the cron is harmless.

const RUN_HOUR_UTC = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

function certStatusFor(expiryDate: string | Date, current: string): string {
  return storedCertStatusFor(expiryDate, current);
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
    await refreshAllVehicleMot({ all: true });
  } catch (err) {
    console.error("[DailyRefresh] MOT refresh failed:", err);
  }
  try {
    await refreshTrainingMatrixStatuses();
  } catch (err) {
    console.error("[DailyRefresh] Training matrix refresh failed:", err);
  }
  // Backstop for the external cron, so the QuickBooks refresh token keeps being renewed.
  try {
    await ensureQuickBooksTokenFresh();
  } catch (err) {
    console.error("[DailyRefresh] QuickBooks refresh failed:", describeQuickBooksError(err));
  }
  // Neither throws; both are de-duplicated so each is sent at most once a day.
  await sendExpiredCardAlerts();
  await checkAndSendSubcontractorExpiryReminders();
}

function msUntilNextRun(): number {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), RUN_HOUR_UTC));
  if (next.getTime() <= now.getTime()) next.setTime(next.getTime() + DAY_MS);
  return next.getTime() - now.getTime();
}

// Each UTC day's refresh is claimed once across all instances, so a cold start or an extra
// autoscale instance doesn't repeat the full DVSA refresh. If the claiming instance dies
// mid-run, the external cron endpoints remain as the backstop.
async function runDailyRefreshOnce(): Promise<void> {
  try {
    const today = new Date().toISOString().slice(0, 10);
    if (!(await claimDaily("daily_refresh", today))) {
      console.log("[DailyRefresh] Already claimed for today by another run; skipping.");
      return;
    }
  } catch (err) {
    // Can't tell whether it ran: skip rather than risk a duplicate refresh on every boot.
    console.error("[DailyRefresh] Could not claim today's run; skipping:", err);
    return;
  }
  await runDailyRefresh();
}

export function startDailyRefresh(): void {
  const schedule = () => {
    setTimeout(async () => {
      await runDailyRefreshOnce();
      schedule();
    }, msUntilNextRun());
  };
  schedule();
  // Catch up on boot so a restart never leaves data a day stale (once per day in total).
  void runDailyRefreshOnce();
  console.log("[DailyRefresh] Scheduled daily at 03:00 UTC (also catches up on startup, once a day).");
}
