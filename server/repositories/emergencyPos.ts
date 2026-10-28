// Emergency breakdown POs.
import { emergencyPos } from "@shared/schema";
import type { Project, Supplier, EmergencyPo, InsertEmergencyPo } from "@shared/schema";
import { txDb as db, inTransaction, advisoryLock } from "../dbTransaction";
import { eq, and, desc } from "drizzle-orm";
import ErrorLogger from "../errorLogger";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { NotInCompanyError, EmergencyLimitError } from "./common";
import { TrainingStorage } from "./training";

export class EmergencyPoStorage extends TrainingStorage {
  // Emergency PO operations
  async getEmergencyPos(): Promise<EmergencyPo[]> {
    try {
      return await db.select().from(emergencyPos).where(eq(emergencyPos.companyId, cid())).orderBy(desc(emergencyPos.createdAt));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmergencyPos', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getEmergencyPo(id: number): Promise<EmergencyPo | undefined> {
    try {
      const [epo] = await db.select().from(emergencyPos).where(and(eq(emergencyPos.id, id), eq(emergencyPos.companyId, cid())));
      return epo;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmergencyPo', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
      throw error;
    }
  }

  // Creates an emergency PO, enforcing the user's weekly limit and numbering under
  // locks so parallel requests can neither exceed the limit nor share a number.
  async createEmergencyPo(epoData: InsertEmergencyPo, weeklyLimit?: number): Promise<EmergencyPo> {
    try {
      if (!(await this.getProject(epoData.projectId))) throw new NotInCompanyError('Project', epoData.projectId);
      if (!(await this.getSupplier(epoData.supplierId))) throw new NotInCompanyError('Supplier', epoData.supplierId);
      if (epoData.supplierDepotId) {
        const depot = await this.getSupplierDepot(epoData.supplierDepotId);
        if (!depot || depot.supplierId !== epoData.supplierId) throw new NotInCompanyError('Supplier depot', epoData.supplierDepotId);
      }
      return await inTransaction(async () => {
        if (weeklyLimit !== undefined && epoData.createdById) {
          await advisoryLock(`epo-user:${epoData.createdById}`);
          const used = await this.getUserEmergencyPoCountThisWeek(epoData.createdById);
          if (used >= weeklyLimit) throw new EmergencyLimitError(weeklyLimit);
        }
        const epoNumber = await this.generateEmergencyPoNumber();
        const [epo] = await db.insert(emergencyPos).values({ ...withoutCompany(epoData), companyId: cid(), epoNumber }).returning();
        return epo;
      });
    } catch (error) {
      if (!(error instanceof EmergencyLimitError)) {
        await ErrorLogger.logDatabaseError('createEmergencyPo', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { projectId: epoData.projectId, supplierId: epoData.supplierId });
      }
      throw error;
    }
  }

  async updateEmergencyPo(id: number, epoData: Partial<InsertEmergencyPo>): Promise<EmergencyPo | undefined> {
    try {
      const [epo] = await db
        .update(emergencyPos)
        .set({ ...withoutCompany(epoData), updatedAt: new Date() })
        .where(and(eq(emergencyPos.id, id), eq(emergencyPos.companyId, cid())))
        .returning();
      return epo;
    } catch (error) {
      await ErrorLogger.logDatabaseError('updateEmergencyPo', error instanceof Error ? error : new Error(String(error)), undefined, String(id), epoData);
      throw error;
    }
  }

  async getEmergencyPosAwaitingReconciliation(): Promise<EmergencyPo[]> {
    try {
      return await db
        .select()
        .from(emergencyPos)
        .where(and(eq(emergencyPos.reconciledInQuickbooks, false), eq(emergencyPos.companyId, cid())))
        .orderBy(desc(emergencyPos.createdAt));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmergencyPosAwaitingReconciliation', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }
}
