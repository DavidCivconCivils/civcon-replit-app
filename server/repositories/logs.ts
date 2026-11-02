// Error and system (activity) logs.
import { errorLogs, systemLogs } from "@shared/schema";
import type { ErrorLog, SystemLog, InsertErrorLog, InsertSystemLog } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, and, desc, count, gte, lte } from "drizzle-orm";
import ErrorLogger from "../errorLogger";
import { currentCompanyId as cid, maybeCompanyId, withoutCompany } from "../companyContext";
import { companyErrorLogs } from "./common";
import { EmailStorage } from "./email";

export class LogStorage extends EmailStorage {
  // Error Log operations
  async getErrorLogs(limit: number = 100): Promise<ErrorLog[]> {
    try {
      return await db
        .select()
        .from(errorLogs)
        .where(companyErrorLogs())
        .orderBy(desc(errorLogs.timestamp))
        .limit(Math.min(Math.max(1, limit), 1000));
    } catch (error) {
      console.error("Error fetching error logs:", error);
      return [];
    }
  }

  async createErrorLog(errorLog: InsertErrorLog): Promise<ErrorLog> {
    const [newErrorLog] = await db
      .insert(errorLogs)
      .values({ ...withoutCompany(errorLog), companyId: maybeCompanyId() ?? null })
      .returning();
    return newErrorLog;
  }

  async deleteErrorLog(id: number): Promise<boolean> {
    try {
      const result = await db.delete(errorLogs).where(and(eq(errorLogs.id, id), companyErrorLogs()));
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      console.error("Error deleting error log:", error);
      return false;
    }
  }

  async clearErrorLogs(): Promise<void> {
    try {
      await db.delete(errorLogs).where(companyErrorLogs());
    } catch (error) {
      console.error("Error clearing error logs:", error);
      throw error;
    }
  }

  // System Log operations for activity tracking
  async getSystemLogs(options?: {
    limit?: number;
    offset?: number;
    userId?: string;
    action?: string;
    entityType?: string;
    startDate?: Date;
    endDate?: Date;
  }): Promise<{ logs: SystemLog[]; total: number }> {
    try {
      const limit = options?.limit || 50;
      const offset = options?.offset || 0;
      
      const conditions = [eq(systemLogs.companyId, cid())];
      
      if (options?.userId) {
        conditions.push(eq(systemLogs.userId, options.userId));
      }
      if (options?.action) {
        conditions.push(eq(systemLogs.action, options.action));
      }
      if (options?.entityType) {
        conditions.push(eq(systemLogs.entityType, options.entityType));
      }
      if (options?.startDate) {
        conditions.push(gte(systemLogs.timestamp, options.startDate));
      }
      if (options?.endDate) {
        conditions.push(lte(systemLogs.timestamp, options.endDate));
      }
      
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      
      const [logs, countResult] = await Promise.all([
        db.select()
          .from(systemLogs)
          .where(whereClause)
          .orderBy(desc(systemLogs.timestamp))
          .limit(limit)
          .offset(offset),
        db.select({ count: count() })
          .from(systemLogs)
          .where(whereClause)
      ]);
      
      return {
        logs,
        total: countResult[0]?.count || 0
      };
    } catch (error) {
      await ErrorLogger.logDatabaseError('getSystemLogs', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async createSystemLog(log: InsertSystemLog): Promise<SystemLog> {
    try {
      const [newLog] = await db.insert(systemLogs).values({ ...withoutCompany(log), companyId: maybeCompanyId() ?? null }).returning();
      return newLog;
    } catch (error) {
      await ErrorLogger.logDatabaseError('createSystemLog', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { log });
      throw error;
    }
  }
}
