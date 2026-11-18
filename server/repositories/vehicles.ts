// Fleet vehicles.
import { vehicles } from "@shared/schema";
import type { Vehicle, InsertVehicle } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, and } from "drizzle-orm";
import ErrorLogger from "../errorLogger";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { EmergencyPoStorage } from "./emergencyPos";

export type VehicleTrackingFields = Partial<Pick<Vehicle,
  "ramVehicleId" | "odometerMiles" | "odometerUpdatedAt" | "lastLat" | "lastLng" | "lastAddress" | "lastSeenAt" | "lastEvent" | "trackedDriver">>;

export class VehicleStorage extends EmergencyPoStorage {
  // Vehicle operations for Fleet Management
  async getVehicles(): Promise<Vehicle[]> {
    try {
      return await db.select().from(vehicles).where(eq(vehicles.companyId, cid())).orderBy(vehicles.registration);
    } catch (error) {
      await ErrorLogger.logDatabaseError('getVehicles', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getVehicle(id: number): Promise<Vehicle | undefined> {
    try {
      const [vehicle] = await db.select().from(vehicles).where(and(eq(vehicles.id, id), eq(vehicles.companyId, cid())));
      return vehicle;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id });
      throw error;
    }
  }

  async createVehicle(vehicle: InsertVehicle): Promise<Vehicle> {
    try {
      const [newVehicle] = await db.insert(vehicles).values({ ...withoutCompany(vehicle), companyId: cid() }).returning();
      return newVehicle;
    } catch (error) {
      await ErrorLogger.logDatabaseError('createVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { vehicle });
      throw error;
    }
  }

  async updateVehicle(id: number, vehicle: Partial<InsertVehicle>): Promise<Vehicle | undefined> {
    try {
      const [updatedVehicle] = await db
        .update(vehicles)
        .set({ ...withoutCompany(vehicle), updatedAt: new Date() })
        .where(and(eq(vehicles.id, id), eq(vehicles.companyId, cid())))
        .returning();
      return updatedVehicle;
    } catch (error) {
      await ErrorLogger.logDatabaseError('updateVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id, vehicle });
      throw error;
    }
  }

  // Telematics written by the RAM Tracking sync. Kept apart from updateVehicle so the form schema can't touch it.
  async updateVehicleTracking(id: number, fields: VehicleTrackingFields): Promise<void> {
    try {
      await db.update(vehicles).set(fields).where(and(eq(vehicles.id, id), eq(vehicles.companyId, cid())));
    } catch (error) {
      await ErrorLogger.logDatabaseError('updateVehicleTracking', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id });
      throw error;
    }
  }

  async deleteVehicle(id: number): Promise<boolean> {
    try {
      const result = await db.delete(vehicles).where(and(eq(vehicles.id, id), eq(vehicles.companyId, cid())));
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      await ErrorLogger.logDatabaseError('deleteVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id });
      throw error;
    }
  }
}
