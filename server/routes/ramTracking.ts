// RAM Tracking: live positions, journeys and driver behaviour for the fleet.
import { type Express } from "express";
import { storage } from "../storage";
import { isAuthenticated } from "../auth";
import { requirePermission } from "../permissions";
import {
  isRamConfigured, syncRamVehicles, fetchJourneys, fetchGreenReport, summariseBehaviour, parseRange, normaliseReg,
} from "../ramTracking";

const STALE_AFTER_MS = 2 * 60_000;
const BEHAVIOUR_MAX_DAYS = 31;

export function registerRamTrackingRoutes(app: Express) {
  const view = [isAuthenticated, requirePermission("vehicles.tracking")] as const;

  const trackedVehicles = async () => (await storage.getVehicles()).filter((v) => v.ramVehicleId != null);
  const newest = (vs: { odometerUpdatedAt: Date | null }[]) =>
    vs.reduce<Date | null>((latest, v) => (v.odometerUpdatedAt && (!latest || v.odometerUpdatedAt > latest) ? v.odometerUpdatedAt : latest), null);

  app.get("/api/fleet/tracking/status", ...view, async (_req, res) => {
    try {
      const tracked = await trackedVehicles();
      res.json({ configured: isRamConfigured(), tracked: tracked.length, lastSyncAt: newest(tracked) });
    } catch (error) {
      console.error("Error fetching tracking status:", error);
      res.status(500).json({ message: "Failed to fetch tracking status" });
    }
  });

  app.get("/api/fleet/tracking/live", ...view, async (_req, res) => {
    try {
      if (!isRamConfigured()) return res.json([]);
      let tracked = await trackedVehicles();
      const last = newest(tracked);
      if (!last || Date.now() - last.getTime() > STALE_AFTER_MS) {
        await syncRamVehicles();
        tracked = await trackedVehicles();
      }
      res.json(
        tracked
          .filter((v) => v.lastLat != null && v.lastLng != null)
          .map((v) => ({
            id: v.id, registration: v.registration, make: v.make, model: v.model,
            driver: v.trackedDriver || v.driver, lat: v.lastLat, lng: v.lastLng,
            lastEvent: v.lastEvent, lastSeenAt: v.lastSeenAt, odometerMiles: v.odometerMiles,
          })),
      );
    } catch (error) {
      console.error("Error fetching live positions:", error);
      res.status(500).json({ message: "Failed to fetch live positions" });
    }
  });

  app.get("/api/fleet/tracking/behaviour", ...view, async (req, res) => {
    try {
      const range = parseRange(req.query.from, req.query.to, BEHAVIOUR_MAX_DAYS);
      if ("error" in range) return res.status(400).json({ message: range.error });
      if (!isRamConfigured()) return res.json([]);
      const mine = await storage.getVehicles();
      const drivers = new Map(mine.map((v) => [normaliseReg(v.registration), v.trackedDriver || v.driver]));
      const entries = (await fetchGreenReport(range.from, range.to)).filter((e) => drivers.has(normaliseReg(e.vehicleRegistration)));
      res.json(summariseBehaviour(entries, drivers));
    } catch (error) {
      console.error("Error fetching driver behaviour:", error);
      res.status(502).json({ message: "RAM Tracking is unavailable right now. Try again in a minute." });
    }
  });

  app.get("/api/fleet/tracking/:vehicleId/journeys", ...view, async (req, res) => {
    try {
      const range = parseRange(req.query.from, req.query.to);
      if ("error" in range) return res.status(400).json({ message: range.error });
      const vehicle = await storage.getVehicle(Number(req.params.vehicleId));
      if (!vehicle) return res.status(404).json({ message: "Vehicle not found" });
      if (vehicle.ramVehicleId == null) return res.status(404).json({ message: "This vehicle isn't linked to RAM Tracking" });
      res.json(await fetchJourneys(vehicle.ramVehicleId, range.from, range.to));
    } catch (error) {
      console.error("Error fetching journeys:", error);
      res.status(502).json({ message: "RAM Tracking is unavailable right now. Try again in a minute." });
    }
  });

  app.post("/api/fleet/tracking/sync", isAuthenticated, requirePermission("vehicles.manage"), async (_req, res) => {
    const result = await syncRamVehicles();
    res.status(result.ok ? 200 : 502).json(result);
  });
}
