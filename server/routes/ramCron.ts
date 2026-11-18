// Cron endpoints for RAM Tracking (position sync, daily driver-behaviour email).
import { type Express, type Request, type Response } from "express";
import { syncRamVehicles } from "../ramTracking";
import { sendBehaviourAlerts } from "../ramBehaviourAlert";

interface CronHelpers {
  requireCronSecret: (req: Request, res: Response) => boolean;
  forEachCompany: <T>(job: () => Promise<T>) => Promise<Record<string, T | { ok: false; error: string }>>;
}

export function registerRamCronRoutes(app: Express, { requireCronSecret, forEachCompany }: CronHelpers) {
  // Position and odometer sync (run every ~15 minutes).
  app.post('/api/internal/cron/ram-sync', async (req, res) => {
    if (!requireCronSecret(req, res)) return;
    try {
      const companies = await forEachCompany(() => syncRamVehicles());
      const ok = Object.values(companies).every((result: any) => result?.ok !== false);
      res.status(ok ? 200 : 502).json({ ok, companies });
    } catch (err) {
      console.error('[cron] ram sync failed:', err);
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // Daily driver-behaviour email (yesterday's speeding and idling).
  app.post('/api/internal/cron/ram-behaviour', async (req, res) => {
    if (!requireCronSecret(req, res)) return;
    try {
      const companies = await forEachCompany(() => sendBehaviourAlerts());
      const ok = Object.values(companies).every((result: any) => result?.skipped !== 'error' && result?.ok !== false);
      res.status(ok ? 200 : 502).json({ ok, companies });
    } catch (err) {
      console.error('[cron] ram behaviour failed:', err);
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
}
