// In-app notifications.
import { notifications } from "@shared/schema";
import type { Notification, InsertNotification } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, and, desc, count } from "drizzle-orm";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { ReportStorage } from "./reports";

export class NotificationStorage extends ReportStorage {
  // Notification operations
  async getNotifications(userId: string, limit: number = 50): Promise<Notification[]> {
    return await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.companyId, cid())))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
  }

  async getUnreadNotificationCount(userId: string): Promise<number> {
    const result = await db
      .select({ count: count(notifications.id) })
      .from(notifications)
      .where(and(
        eq(notifications.userId, userId),
        eq(notifications.isRead, false),
        eq(notifications.companyId, cid())
      ));
    
    return result[0]?.count || 0;
  }

  async createNotification(notificationData: InsertNotification): Promise<Notification> {
    const [notification] = await db
      .insert(notifications)
      .values({ ...withoutCompany(notificationData), companyId: cid() })
      .returning();
    
    // Broadcast real-time update for notification creation
    const broadcast = (global as any).broadcast;
    if (broadcast) {
      broadcast({
        type: 'notification_created',
        data: {
          userId: notification.userId,
          type: notification.type,
          message: notification.message
        }
      });
    }
    
    return notification;
  }

  async markNotificationAsRead(notificationId: number, userId: string): Promise<boolean> {
    const result = await db
      .update(notifications)
      .set({ 
        isRead: true, 
        readAt: new Date() 
      })
      .where(and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId),
        eq(notifications.companyId, cid())
      ))
      .returning();
    
    return result.length > 0;
  }

  async markAllNotificationsAsRead(userId: string): Promise<boolean> {
    const result = await db
      .update(notifications)
      .set({ 
        isRead: true, 
        readAt: new Date() 
      })
      .where(and(
        eq(notifications.userId, userId),
        eq(notifications.isRead, false),
        eq(notifications.companyId, cid())
      ))
      .returning();
    
    return result.length > 0;
  }

  async deleteNotification(notificationId: number, userId: string): Promise<boolean> {
    const result = await db
      .delete(notifications)
      .where(and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId),
        eq(notifications.companyId, cid())
      ))
      .returning();
    
    return result.length > 0;
  }
}
