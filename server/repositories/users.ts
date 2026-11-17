// Users, sessions and app settings.
import { users, requisitions, emailLogs, appSettings, notifications, sessions, emergencyPos, userCompanies } from "@shared/schema";
import type { User, EmailLog, UpsertUser } from "@shared/schema";
import { txDb as db, inTransaction } from "../dbTransaction";
import { eq, and, desc, sql, count, gte, inArray } from "drizzle-orm";
import * as crypto from "crypto";
import ErrorLogger from "../errorLogger";
import { currentCompanyId as cid } from "../companyContext";
import { companyUserIds, ukWeekStart } from "./common";

// A user counts as "online" if their last heartbeat was within this window
const ONLINE_WINDOW_MS = 60 * 1000;

export class UserStorage {
  // User operations
  async getUser(id: string): Promise<User | undefined> {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, id));
      return user;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getUser', error instanceof Error ? error : new Error(String(error)), id, undefined, { id });
      throw error;
    }
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async getUsers(): Promise<User[]> {
    const allUsers = await db.select().from(users);
    return allUsers;
  }

  // Users with access to the active company.
  async getCompanyUsers(): Promise<User[]> {
    return db.select().from(users).where(inArray(users.id, companyUserIds()));
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    try {
      const [user] = await db.select().from(users).where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`).limit(1);
      return user;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getUserByEmail', error instanceof Error ? error : new Error(String(error)), undefined, email);
      throw error;
    }
  }

  async createUser(userData: UpsertUser): Promise<User> {
    try {
      // Generate a random ID if one is not provided
      if (!userData.id) {
        userData.id = crypto.randomUUID();
      }

      const [user] = await db.insert(users).values(userData).returning();
      return user;
    } catch (error) {
      await ErrorLogger.logDatabaseError('createUser', error instanceof Error ? error : new Error(String(error)), userData.id, userData.email ?? undefined, { role: userData.role });
      throw error;
    }
  }

  async updateUser(id: string, userData: Partial<UpsertUser>): Promise<User | undefined> {
    const [updatedUser] = await db
      .update(users)
      .set({ 
        ...userData,
        updatedAt: new Date() 
      })
      .where(eq(users.id, id))
      .returning();

    return updatedUser;
  }

  // Removes the account. Someone who has approved, ordered or audited anything is
  // part of the record, so their account is deactivated instead and their history kept.
  async deleteUser(id: string): Promise<'deleted' | 'deactivated' | false> {
    if (!(await this.getUser(id))) return false;
    try {
      await inTransaction(async () => {
        await db.delete(notifications).where(eq(notifications.userId, id));
        await db.update(emailLogs).set({ userId: null }).where(eq(emailLogs.userId, id));
        await db.delete(userCompanies).where(eq(userCompanies.userId, id));
        await db.delete(users).where(eq(users.id, id));
      });
      await this.deleteUserSessions(id);
      return 'deleted';
    } catch (error) {
      if ((error as any)?.code !== '23503' && (error as any)?.cause?.code !== '23503') throw error;
      await db.update(users).set({ isActive: false, updatedAt: new Date() }).where(eq(users.id, id));
      await this.deleteUserSessions(id);
      return 'deactivated';
    }
  }

  async getActiveSessions(): Promise<string[]> {
    try {
      const cutoff = new Date(Date.now() - ONLINE_WINDOW_MS);
      const activeUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(and(gte(users.lastSeenAt, cutoff), eq(users.isActive, true), inArray(users.id, companyUserIds())));
      return activeUsers.map(u => u.id);
    } catch (error) {
      console.error("Error fetching active sessions:", error);
      await ErrorLogger.logDatabaseError('getActiveSessions', error instanceof Error ? error : new Error(String(error)), undefined, undefined, {});
      return [];
    }
  }

  async getOnlineUsers(): Promise<{ id: string; name: string }[]> {
    try {
      const cutoff = new Date(Date.now() - ONLINE_WINDOW_MS);
      const activeUsers = await db
        .select({
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        })
        .from(users)
        .where(and(gte(users.lastSeenAt, cutoff), eq(users.isActive, true), inArray(users.id, companyUserIds())));
      return activeUsers.map(u => ({
        id: u.id,
        name: u.firstName && u.lastName
          ? `${u.firstName} ${u.lastName}`
          : u.email ?? u.id,
      }));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getOnlineUsers', error instanceof Error ? error : new Error(String(error)), undefined, undefined, {});
      throw error;
    }
  }

  async deleteUserSessions(userId: string): Promise<number> {
    try {
      // Delete sessions where the passport user matches, using JSONB query
      const deleted = await db
        .delete(sessions)
        .where(sql`${sessions.sess}->'passport'->>'user' = ${userId}`)
        .returning({ sid: sessions.sid });

      return deleted.length;
    } catch (error) {
      console.error("Error deleting user sessions:", error);
      await ErrorLogger.logDatabaseError('deleteUserSessions', error instanceof Error ? error : new Error(String(error)), userId, undefined, {});
      throw error;
    }
  }

  async updateUserPassword(userId: string, newPassword: string): Promise<User | undefined> {
    console.log(`Updating password for user ID: ${userId}`);
    const [updatedUser] = await db
      .update(users)
      .set({ 
        password: newPassword,
        updatedAt: new Date() 
      })
      .where(eq(users.id, userId))
      .returning();

    console.log("Password update result:", updatedUser ? "Success" : "Failed");
    return updatedUser;
  }

  async getUserEmailLogs(userId: string, limit: number = 50): Promise<EmailLog[]> {
    return await db
      .select()
      .from(emailLogs)
      .where(and(eq(emailLogs.userId, userId), eq(emailLogs.companyId, cid())))
      .orderBy(desc(emailLogs.sentAt))
      .limit(limit);
  }

  async getUserExpenditures(): Promise<{ userId: string, userName: string, totalAmount: string, requisitionCount: number }[]> {
    return db.select({
      userId: users.id,
      userName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      totalAmount: sql<string>`SUM(${requisitions.totalAmount})::text`,
      requisitionCount: sql<number>`COUNT(${requisitions.id})`
    })
    .from(requisitions)
    .innerJoin(users, eq(requisitions.requestedById, users.id))
    .where(and(inArray(requisitions.status, ['approved', 'processed']), eq(requisitions.companyId, cid())))
    .groupBy(users.id, users.firstName, users.lastName)
    .orderBy(desc(sql`SUM(${requisitions.totalAmount})`));
  }

  async getUserEmergencyPoCountThisWeek(userId: string): Promise<number> {
    try {
      const result = await db
        .select({ count: count() })
        .from(emergencyPos)
        .where(
          and(
            eq(emergencyPos.createdById, userId),
            eq(emergencyPos.companyId, cid()),
            sql`${emergencyPos.createdAt} >= ${ukWeekStart}`
          )
        );
      
      return result[0]?.count || 0;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getUserEmergencyPoCountThisWeek', error instanceof Error ? error : new Error(String(error)), userId);
      throw error;
    }
  }

  async getAllUsersEmergencyPoCountsThisWeek(): Promise<{ userId: string; count: number }[]> {
    try {
      const result = await db
        .select({ 
          userId: emergencyPos.createdById,
          count: count() 
        })
        .from(emergencyPos)
        .where(and(sql`${emergencyPos.createdAt} >= ${ukWeekStart}`, eq(emergencyPos.companyId, cid())))
        .groupBy(emergencyPos.createdById);
      
      return result.map(r => ({ userId: r.userId ?? '', count: r.count }));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getAllUsersEmergencyPoCountsThisWeek', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getUsersByRole(role: string): Promise<User[]> {
    return db.select().from(users).where(and(eq(users.role, role), eq(users.isActive, true), inArray(users.id, companyUserIds())));
  }

  async getAppSetting<T = unknown>(key: string): Promise<T | undefined> {
    const [row] = await db.select().from(appSettings).where(and(eq(appSettings.companyId, cid()), eq(appSettings.key, key)));
    return row?.value as T | undefined;
  }

  async setAppSetting(key: string, value: unknown, updatedBy?: string): Promise<void> {
    await db.insert(appSettings)
      .values({ companyId: cid(), key, value, updatedBy: updatedBy ?? null })
      .onConflictDoUpdate({ target: [appSettings.companyId, appSettings.key], set: { value, updatedBy: updatedBy ?? null, updatedAt: new Date() } });
  }
}
