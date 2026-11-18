// Users, settings, session heartbeat, cron jobs.
import { type Express, type Request, type Response } from "express";
import crypto from "crypto";
import { storage } from "../storage";
import { isAuthenticated, hashPassword } from "../auth";
import { z } from "zod";
import { updateReportSettingsSchema } from "@shared/schema";
import { fromZodError } from "zod-validation-error";
import ErrorLogger from "../errorLogger";
import { checkAndSendExpiryReminders, sendExpiredCardAlerts } from "../complianceReminders";
import { getReportSettings, saveReportSettings } from "../reportSettings";
import { refreshAllVehicleMot } from "../dvsaScheduler";
import { syncRamVehicles } from "../ramTracking";
import { checkAndSendSubcontractorExpiryReminders } from "../subcontractorReminders";
import { ensureQuickBooksTokenFresh } from "../quickbooks";
import { getAllUserCompanyIds, setUserCompanies, listActiveCompanySummaries } from "../companies";
import { currentCompanyId, maybeCompanyId, runWithCompany } from "../companyContext";
import { passwordSchema, userWriteSchema } from "./shared";
import { can } from "../permissions";
import { isDeveloper, hasFullAccess } from "@shared/permissions";

// Only a developer may create, change, sign out or delete a developer account, or grant the role.
const DEVELOPER_ONLY = "Only a developer can manage developer accounts";
function touchesDeveloper(actor: { role?: string | null }, ...roles: (string | null | undefined)[]): boolean {
  return !isDeveloper(actor.role) && roles.some(isDeveloper);
}

export function registerAdminRoutes(app: Express) {
  // Internal cron endpoints — replace in-process daily schedulers so the web
  // container can actually idle out on Replit Autoscale. Trigger these from
  // a free external cron (cron-job.org / GitHub Actions / Replit Scheduled
  // Deployment) using the CRON_SECRET header.
  function requireCronSecret(req: Request, res: Response): boolean {
    const expected = process.env.CRON_SECRET;
    if (!expected) {
      res.status(503).json({ message: 'CRON_SECRET not configured' });
      return false;
    }
    const provided = Buffer.from(req.header('x-cron-secret') ?? '');
    const wanted = Buffer.from(expected);
    if (provided.length !== wanted.length || !crypto.timingSafeEqual(provided, wanted)) {
      res.status(401).json({ message: 'Unauthorized' });
      return false;
    }
    return true;
  }
  // Cron jobs run outside any request, so they act on each active company in turn.
  // One company's failure is reported for that company and doesn't stop the rest.
  async function forEachCompany<T>(job: () => Promise<T>): Promise<Record<string, T | { ok: false; error: string }>> {
    const results: Record<string, T | { ok: false; error: string }> = {};
    for (const company of await listActiveCompanySummaries()) {
      try {
        results[company.code] = await runWithCompany(company.id, job);
      } catch (err) {
        console.error(`[cron] job failed for company ${company.code}:`, err);
        results[company.code] = { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    }
    return results;
  }
  // Outstanding-work digest, overdue reminders and the Monday summary (each once a day at most).
  app.post('/api/internal/cron/outstanding', async (req, res) => {
    if (!requireCronSecret(req, res)) return;
    try {
      const { runOutstandingJobs } = await import('../outstandingJobs');
      await runOutstandingJobs();
      res.json({ ok: true });
    } catch (err) {
      console.error('[cron] outstanding jobs failed:', err);
      res.status(500).json({ ok: false });
    }
  });
  app.post('/api/internal/cron/compliance-reminders', async (req, res) => {
    if (!requireCronSecret(req, res)) return;
    try {
      const companies = await forEachCompany(async () => {
        const result = await checkAndSendExpiryReminders();
        const expiredCards = await sendExpiredCardAlerts();
        return { ...result, expiredCards };
      });
      res.json({ ok: true, companies });
    } catch (err) {
      console.error('[cron] compliance reminders failed:', err);
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
  app.post('/api/internal/cron/dvsa-refresh', async (req, res) => {
    if (!requireCronSecret(req, res)) return;
    try {
      const companies = await forEachCompany(() => refreshAllVehicleMot({ onlyExpiringWithinDays: req.body?.windowDays }));
      const ok = Object.values(companies).every((result: any) => result?.ok !== false);
      res.status(ok ? 200 : 502).json({ ok, companies });
    } catch (err) {
      console.error('[cron] dvsa refresh failed:', err);
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
  // RAM Tracking position and odometer sync (run every ~15 minutes).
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
  app.post('/api/internal/cron/subcontractor-expiry-reminders', async (req, res) => {
    if (!requireCronSecret(req, res)) return;
    try {
      const companies = await forEachCompany(() => checkAndSendSubcontractorExpiryReminders());
      res.json({ ok: true, companies });
    } catch (err) {
      console.error('[cron] subcontractor expiry reminders failed:', err);
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
  // Keeps the QuickBooks connection alive indefinitely — refreshes the OAuth
  // token before it expires. Daily is ample: each refresh renews the 100-day
  // refresh token window. Companies that never connected are skipped.
  app.post('/api/internal/cron/quickbooks-refresh', async (req, res) => {
    if (!requireCronSecret(req, res)) return;
    try {
      const companies = await forEachCompany(() => ensureQuickBooksTokenFresh());
      if (!Object.values(companies).some((r: any) => r?.connected)) {
        // A missing connection is reported as a failure so the scheduler alerts on it.
        // 409, not 503: it needs an admin to reconnect, so a retry won't help.
        return res.status(409).json({
          ok: false,
          connected: false,
          error: 'QuickBooks is not connected — an admin needs to reconnect it in Settings',
        });
      }
      res.json({ ok: true, connected: true, companies });
    } catch (err) {
      console.error('[cron] quickbooks refresh failed:', err);
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
  // Auth routes
  app.get('/api/user', isAuthenticated, async (req: any, res) => {
    try {
      // User is already attached to req by passport
      // Don't send password back to client
      const { password, ...userWithoutPassword } = req.user;
      res.json(userWithoutPassword);
    } catch (error) {
      console.error("Error fetching user:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });
  // Session heartbeat endpoint - extends session and returns timeout config
  app.post('/api/session/heartbeat', isAuthenticated, async (req: any, res) => {
    try {
      // Touch the session to extend it (express-session will update the expire time)
      if (req.session) {
        req.session.lastActivity = Date.now();
        req.session.touch();
      }

      // Update lastSeenAt so online presence is tracked (60s online window)
      await storage.updateUser(req.user.id, { lastSeenAt: new Date() });

      // Return session timeout configuration (30 minutes in milliseconds)
      const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
      const WARNING_BEFORE_MS = 5 * 60 * 1000; // 5 minutes before timeout

      res.json({
        success: true,
        sessionTimeout: SESSION_TIMEOUT_MS,
        warningBefore: WARNING_BEFORE_MS,
        serverTime: Date.now(),
        activeCompanyId: maybeCompanyId() ?? null
      });
    } catch (error) {
      console.error("Error in session heartbeat:", error);
      res.status(500).json({ message: "Failed to extend session" });
    }
  });
  // Report email settings (admin only): who receives the compliance report and expired-cards alert
  app.get('/api/settings/reports', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'report_settings.manage'))) return res.status(403).json({ message: "Unauthorized access" });
    try {
      res.json(await getReportSettings());
    } catch (error) {
      console.error("Error fetching report settings:", error);
      res.status(500).json({ message: "Failed to fetch report settings" });
    }
  });
  app.put('/api/settings/reports', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'report_settings.manage'))) return res.status(403).json({ message: "Unauthorized access" });
    const parsed = updateReportSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Invalid report settings" });
    }
    try {
      await saveReportSettings(parsed.data, req.user.id);
      res.json(await getReportSettings());
    } catch (error) {
      console.error("Error saving report settings:", error);
      res.status(500).json({ message: "Failed to save report settings" });
    }
  });
  // User management routes (admin only)
  app.get('/api/users', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'users.view'))) {
        await ErrorLogger.logError('Unauthorized access to /api/users', 
          req.user?.id, req.user?.email, req.originalUrl, { 
          endpoint: req.path, method: req.method, statusCode: 403 
        });
        return res.status(403).json({ message: "Unauthorized access" });
      }
      
      const [users, companyIdsByUser] = await Promise.all([storage.getUsers(), getAllUserCompanyIds()]);
      // Don't send passwords back to client
      const usersWithoutPasswords = users.map(user => {
        const { password, ...userWithoutPassword } = user;
        return { ...userWithoutPassword, companyIds: companyIdsByUser.get(user.id) ?? [] };
      });
      
      res.json(usersWithoutPasswords);
    } catch (error) {
      console.error("Error fetching users:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });
  // Minimal user list for pickers (linking an employee or a vehicle driver to a login). No emails or roles.
  app.get('/api/users/options', isAuthenticated, async (req: any, res) => {
    try {
      const allowed = (await can(req.user, 'users.view')) || (await can(req.user, 'training.manage')) || (await can(req.user, 'vehicles.manage'));
      if (!allowed) return res.status(403).json({ message: "Unauthorized access" });
      const users = await storage.getUsers();
      res.json(users.map(u => ({
        id: u.id,
        name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email,
        isActive: u.isActive !== false,
      })));
    } catch (error) {
      console.error("Error fetching user options:", error);
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });
  // Get active sessions (admin only)
  app.get('/api/users/active-sessions', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'users.view'))) {
        return res.status(403).json({ message: "Unauthorized access" });
      }

      // Query active sessions from the database
      const activeSessions = await storage.getActiveSessions();
      
      res.json(activeSessions);
    } catch (error) {
      console.error("Error fetching active sessions:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to fetch active sessions" });
    }
  });
  // Online count — accessible to all authenticated users.
  // Admins get full name list; others get count only.
  app.get('/api/users/online-count', isAuthenticated, async (req: any, res) => {
    try {
      const onlineUsers = await storage.getOnlineUsers();
      const isAdmin = await can(req.user, 'users.view');
      res.json({
        count: onlineUsers.length,
        users: isAdmin ? onlineUsers : undefined,
      });
    } catch (error) {
      console.error('Error fetching online count:', error);
      await ErrorLogger.logError(
        error instanceof Error ? error : new Error(String(error)),
        req.user?.id, req.user?.email, req.originalUrl,
        { endpoint: req.path, method: req.method, statusCode: 500 }
      );
      res.status(500).json({ message: 'Failed to fetch online count' });
    }
  });
  // Force logout a user by deleting their sessions (admin only)
  app.post('/api/users/:id/force-logout', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'users.manage'))) {
        return res.status(403).json({ message: "Unauthorized access" });
      }

      const targetUserId = req.params.id;
      
      // Prevent admin from logging out themselves
      if (targetUserId === req.user.id) {
        return res.status(400).json({ message: "You cannot force logout yourself" });
      }

      // Get the target user to include their name in the response
      const targetUser = await storage.getUser(targetUserId);
      if (targetUser && touchesDeveloper(req.user, targetUser.role)) {
        return res.status(403).json({ message: DEVELOPER_ONLY });
      }
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Delete all sessions for this user
      const deletedCount = await storage.deleteUserSessions(targetUserId);
      await storage.updateUser(targetUserId, { lastSeenAt: null });

      res.json({ 
        success: true, 
        message: `${targetUser.firstName} ${targetUser.lastName} has been logged out`,
        sessionsDeleted: deletedCount
      });
    } catch (error) {
      console.error("Error forcing user logout:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to force logout user" });
    }
  });
  app.post('/api/users', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'users.manage'))) {
        await ErrorLogger.logError('Unauthorized access to POST /api/users', 
          req.user?.id, req.user?.email, req.originalUrl, { 
          endpoint: req.path, method: req.method, statusCode: 403 
        });
        return res.status(403).json({ message: "Unauthorized access" });
      }
      
      const parsed = userWriteSchema.extend({ password: passwordSchema }).safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: fromZodError(parsed.error).message });
      }
      const { companyIds: requestedCompanyIds, ...body } = parsed.data;
      if (touchesDeveloper(req.user, body.role)) {
        return res.status(403).json({ message: DEVELOPER_ONLY });
      }

      if (await storage.getUserByEmail(body.email)) {
        return res.status(400).json({ message: "Email already in use" });
      }

      // Default to the company the admin is working in.
      const companyIds = requestedCompanyIds ?? [currentCompanyId()];
      const newUser = await storage.createUser({
        ...body,
        id: crypto.randomUUID(),
        password: await hashPassword(body.password),
      });
      await setUserCompanies(newUser.id, companyIds);
      
      const { password, ...userWithoutPassword } = newUser;
      res.status(201).json({ ...userWithoutPassword, companyIds });
    } catch (error) {
      console.error("Error creating user:", error);
      res.status(500).json({ message: "Failed to create user" });
    }
  });
  app.put('/api/users/:id', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'users.manage'))) {
        return res.status(403).json({ message: "Unauthorized access" });
      }
      
      const userId = req.params.id;
      
      // Check if user exists
      const existingUser = await storage.getUser(userId);
      if (!existingUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const parsed = userWriteSchema.partial().extend({
        password: z.union([passwordSchema, z.literal('')]).optional(),
      }).safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: fromZodError(parsed.error).message });
      }
      const { companyIds, password: newPassword, ...changes } = parsed.data;
      if (touchesDeveloper(req.user, existingUser.role, changes.role)) {
        return res.status(403).json({ message: DEVELOPER_ONLY });
      }
      if (userId === req.user.id && companyIds?.length === 0) {
        return res.status(400).json({ message: "You can't remove your own access to every company" });
      }
      if (userId === req.user.id && (changes.isActive === false || (changes.role && !hasFullAccess(changes.role)))) {
        return res.status(400).json({ message: "You can't deactivate your own account or remove your own admin role" });
      }
      if (changes.email && changes.email.toLowerCase() !== existingUser.email.toLowerCase()) {
        const clash = await storage.getUserByEmail(changes.email);
        if (clash && clash.id !== userId) {
          return res.status(400).json({ message: "Email already in use" });
        }
      }

      const userData: Partial<typeof changes & { password: string }> = { ...changes };
      if (newPassword) {
        userData.password = await hashPassword(newPassword);
      }

      const updatedUser = await storage.updateUser(userId, userData);
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }
      if (companyIds) {
        await setUserCompanies(userId, companyIds);
      }

      // A new password, role or deactivation takes effect on every device now.
      const roleChanged = changes.role !== undefined && changes.role !== existingUser.role;
      if (newPassword || roleChanged || changes.isActive === false) {
        if (userId !== req.user.id) await storage.deleteUserSessions(userId);
      }

      // Deactivating a login also marks their linked training employee(s) inactive, so they drop out of
      // the training alerts. Reactivating does not undo it: that stays a manual choice.
      let deactivatedEmployees = 0;
      if (changes.isActive === false && existingUser.isActive !== false) {
        deactivatedEmployees = await storage.deactivateEmployeesForUser(userId);
      }

      const { password, ...userWithoutPassword } = updatedUser;
      res.json({ ...userWithoutPassword, deactivatedEmployees });
    } catch (error) {
      console.error("Error updating user:", error);
      res.status(500).json({ message: "Failed to update user" });
    }
  });
  app.delete('/api/users/:id', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'users.manage'))) {
        return res.status(403).json({ message: "Unauthorized access" });
      }
      
      const userId = req.params.id;
      
      // Check if user exists
      const existingUser = await storage.getUser(userId);
      if (!existingUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      if (touchesDeveloper(req.user, existingUser.role)) {
        return res.status(403).json({ message: DEVELOPER_ONLY });
      }

      // Don't allow deleting yourself
      if (userId === req.user.id) {
        return res.status(400).json({ message: "Cannot delete your own account" });
      }
      
      const outcome = await storage.deleteUser(userId);
      if (!outcome) {
        return res.status(404).json({ message: "User not found" });
      }
      res.json({
        message: outcome === 'deleted'
          ? "User deleted successfully"
          : "This user has approvals or orders on record, so the account was deactivated instead of deleted",
        outcome,
      });
    } catch (error) {
      console.error("Error deleting user:", error);
      res.status(500).json({ message: "Failed to delete user" });
    }
  });
  // Email logs routes
  app.get('/api/users/:id/email-logs', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.params.id;
      
      // Check if user is requesting their own logs or is admin
      if (req.user.id !== userId && !(await can(req.user, 'users.view'))) {
        return res.status(403).json({ message: "Unauthorized access" });
      }
      
      const emailLogs = await storage.getUserEmailLogs(userId);
      res.json(emailLogs);
    } catch (error) {
      console.error("Error fetching email logs:", error);
      res.status(500).json({ message: "Failed to fetch email logs" });
    }
  });
}
