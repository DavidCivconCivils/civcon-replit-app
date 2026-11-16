// Keeping open tabs on the current build. /api/version tells a tab which build the server runs
// and whether an emergency update has been forced; the tab decides when to reload
// (client/src/hooks/useAppUpdates.ts).
import { type Express } from "express";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { systemSettings } from "@shared/schema";
import { requirePermission } from "./permissions";
import { getBuildInfo } from "./buildInfo";
import { DEPLOY_ID } from "./routes/shared";

const FORCE_KEY = "force_update";
/** Tabs older than a forced update reload after this warning. */
export const FORCE_UPDATE_WARNING_SECONDS = 60;

export type ForceUpdate = { at: string; byName: string };

// Every tab asks about once a minute; a short cache keeps that off the database.
let cache: { value: ForceUpdate | null; at: number } | null = null;
const CACHE_MS = 10_000;

export async function getForceUpdate(): Promise<ForceUpdate | null> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  let value: ForceUpdate | null = null;
  try {
    const [row] = await db.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, FORCE_KEY));
    const v = row?.value as Partial<ForceUpdate> | undefined;
    if (v?.at && !Number.isNaN(Date.parse(v.at))) value = { at: v.at, byName: String(v.byName ?? "") };
  } catch (error) {
    // Table missing or database down: no forced update rather than a failing version check.
    console.error("Failed to read the force-update flag:", error);
  }
  cache = { value, at: Date.now() };
  return value;
}

export async function setForceUpdate(byName: string): Promise<ForceUpdate> {
  const value: ForceUpdate = { at: new Date().toISOString(), byName };
  await db.insert(systemSettings)
    .values({ key: FORCE_KEY, value, updatedAt: new Date(), updatedByName: byName })
    .onConflictDoUpdate({ target: systemSettings.key, set: { value, updatedAt: new Date(), updatedByName: byName } });
  cache = { value, at: Date.now() };
  return value;
}

export function registerAppUpdateRoutes(app: Express, isAuthenticated: any) {
  // Public: tabs check it even on the sign-in page. Nothing here is sensitive.
  app.get("/api/version", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({
      deployId: DEPLOY_ID,
      serverTime: new Date().toISOString(),
      ...getBuildInfo(),
      forceUpdate: await getForceUpdate(),
      forceUpdateWarningSeconds: FORCE_UPDATE_WARNING_SECONDS,
    });
  });

  // Emergency: every tab opened before now reloads after a 60-second warning.
  app.post("/api/admin/force-update", isAuthenticated, requirePermission("system.maintenance", "Only administrators can force an update"), async (req: any, res) => {
    try {
      const byName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;
      const forceUpdate = await setForceUpdate(byName);
      console.warn(`[updates] ${byName} forced every open tab to update`);
      // Tabs connected to this server hear at once; the rest within a minute (their next check).
      (global as any).broadcastAll?.({ type: "force_update", data: forceUpdate });
      res.json({ forceUpdate, warningSeconds: FORCE_UPDATE_WARNING_SECONDS });
    } catch (error) {
      console.error("Error forcing an update:", error);
      res.status(500).json({ message: "Failed to force the update" });
    }
  });
}
