// Email logs and the email queue.
import { emailLogs, emailQueue } from "@shared/schema";
import type { EmailLog, InsertEmailLog } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, and, desc } from "drizzle-orm";
import { currentCompanyId as cid, maybeCompanyId } from "../companyContext";
import { NotificationStorage } from "./notifications";

export class EmailStorage extends NotificationStorage {
  // Email logs methods (enhanced for comprehensive logging)
  async createEmailLog(emailLogData: InsertEmailLog & { companyId?: number | null }): Promise<EmailLog> {
    const [emailLog] = await db
      .insert(emailLogs)
      .values({
        ...emailLogData,
        // Background senders (the email queue) pass the company explicitly.
        companyId: 'companyId' in emailLogData ? emailLogData.companyId ?? null : maybeCompanyId() ?? null,
        // Support both legacy and new field names
        entityId: emailLogData.entityId || emailLogData.relatedId,
      })
      .returning();
    return emailLog;
  }

  async getAllEmailLogs(limit: number = 100): Promise<EmailLog[]> {
    return await db
      .select()
      .from(emailLogs)
      .where(eq(emailLogs.companyId, cid()))
      .orderBy(desc(emailLogs.sentAt))
      .limit(limit);
  }

  // Enhanced email queue operations
  async getEmailQueueItems(options: {
    limit?: number;
    status?: string;
    emailType?: string;
  } = {}): Promise<any[]> {
    const { status, emailType } = options;
    const limit = Math.min(500, Math.max(1, options.limit ?? 100));
    
    const conditions = [eq(emailQueue.companyId, cid())];
    if (status) {
      conditions.push(eq(emailQueue.status, status as any));
    }
    if (emailType) {
      conditions.push(eq(emailQueue.emailType, emailType));
    }
    
    if (conditions.length > 0) {
      return await db.select().from(emailQueue)
        .where(and(...conditions))
        .orderBy(desc(emailQueue.createdAt))
        .limit(limit);
    } else {
      return await db.select().from(emailQueue)
        .orderBy(desc(emailQueue.createdAt))
        .limit(limit);
    }
  }

  // Get email logs by type
  async getEmailLogsByType(emailType: string, limit: number = 100): Promise<EmailLog[]> {
    return await db.select().from(emailLogs)
      .where(and(eq(emailLogs.emailType, emailType), eq(emailLogs.companyId, cid())))
      .orderBy(desc(emailLogs.sentAt))
      .limit(limit);
  }

  // Get email logs by entity
  async getEmailLogsByEntity(emailType: string, entityId: number): Promise<EmailLog[]> {
    return await db.select().from(emailLogs)
      .where(and(
        eq(emailLogs.emailType, emailType),
        eq(emailLogs.entityId, entityId),
        eq(emailLogs.companyId, cid())
      ))
      .orderBy(desc(emailLogs.sentAt));
  }

  // Delete email queue item
  async deleteEmailQueueItem(id: number): Promise<boolean> {
    try {
      const [item] = await db.select({ id: emailQueue.id }).from(emailQueue)
        .where(and(eq(emailQueue.id, id), eq(emailQueue.companyId, cid())));
      if (!item) return false;

      // First, update any email logs that reference this queue item to set queueId to null
      await db.update(emailLogs)
        .set({ queueId: null })
        .where(eq(emailLogs.queueId, id));
      
      // Now delete the queue item
      const result = await db.delete(emailQueue).where(eq(emailQueue.id, id));
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      console.error("Error deleting email queue item:", error);
      return false;
    }
  }
}
