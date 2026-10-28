import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { execSync } from "child_process";

/** Escape user-supplied strings before embedding in email HTML to prevent injection. */
function htmlEscape(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

import { storage } from "./storage";
import { setupAuth, isAuthenticated, hashPassword, sessionMiddleware } from "./auth";
import { can, canAny, requirePermission, requireAnyPermission, getPermissionsForRole, getOverrides, invalidatePermissionCache } from "./permissions";
import { ROLES, ROLE_META, PERMISSIONS, PERMISSION_MODULES, isKnownRole, isKnownPermission, getPermissionDef, isGrantedByDefault } from "@shared/permissions";
import { z } from "zod";
import { insertProjectSchema, insertProjectDeliveryAddressSchema, insertSupplierSchema, insertSupplierDepotSchema, insertRequisitionSchema, insertRequisitionItemSchema, insertPurchaseOrderSchema, insertSubcontractorSchema, insertSubcontractorCertificationSchema, insertProjectPreferredSuppliersSchema, insertJobRoleSchema, insertEmployeeSchema, insertCertificationTypeSchema, insertEmployeeCertificationSchema, insertVehicleSchema, updateReportSettingsSchema } from "@shared/schema";
import { ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { generatePDF } from "./pdf";
import * as XLSX from 'xlsx';
import { format } from "date-fns";
import { sendEmail } from "./email";
import { notificationService } from "./notificationService";
import { db } from './db';
import { companySettingsUpdateSchema, supplierDepots, emailLogs, emailTracking, changeLogs, isProjectClosedForOrdering } from "@shared/schema";
import { eq, and, or, desc, sql, ne, inArray, lte } from 'drizzle-orm';
import ErrorLogger from './errorLogger';
import { createCacheMiddleware, invalidateCache } from './middleware/caching';
import { checkAndSendExpiryReminders, sendExpiredCardAlerts } from "./complianceReminders";
import { getReportSettings, saveReportSettings } from "./reportSettings";
import { checkAndSendSubcontractorExpiryReminders } from "./subcontractorReminders";
import { refreshAllVehicleMot } from "./dvsaScheduler";
import { trainingImportRequestSchema, runTrainingImport } from "./trainingImport";
import { getAuthUri as getQuickBooksAuthUri, createToken as createQuickBooksToken, ensureQuickBooksTokenFresh, createOAuthState as createQuickBooksOAuthState, verifyOAuthState as verifyQuickBooksOAuthState, fetchQuickBooksCustomers, QuickBooksNotConnectedError, describeQuickBooksError } from "./quickbooks";
import { registerCompanyRoutes, getAllUserCompanyIds, setUserCompanies, getCurrentCompany, listActiveCompanySummaries, getUserCompanySummaries } from "./companies";
import { currentCompanyId, maybeCompanyId, runWithCompany } from "./companyContext";

// Branding for outgoing emails: the active company's name and team addresses.
async function companyName(): Promise<string> {
  return (await getCurrentCompany())?.name ?? 'Civcon Civil Engineering Ltd';
}
async function companyProcurementEmail(): Promise<string> {
  const company = await getCurrentCompany();
  return company?.procurementEmail || company?.email || process.env.PROCUREMENT_EMAIL || 'procurement@civconcivils.co.uk';
}
async function companyComplianceEmail(): Promise<string> {
  const company = await getCurrentCompany();
  return company?.complianceEmail || await companyProcurementEmail();
}

// Optional list of company ids sent with a user create/update form.
const userCompanyIdsSchema = z.array(z.number().int().positive()).max(100).optional();

// Note: Automatic change tracking disabled - only manual system updates should appear in changelog
// Business operations (creating requisitions, suppliers, etc) should not be tracked

// Utility function for date formatting
function formatDate(date: Date | string): string {
  const d = new Date(date);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit', 
    year: 'numeric'
  });
}

// Helper function to safely get client IP from Express's trusted proxy mechanism
// With trust proxy configured, req.ip is already validated and safe to use
function getClientIp(req: Request): string {
  // Express's req.ip respects trust proxy settings and validates X-Forwarded-For
  // Only returns IPs from trusted proxies, preventing client IP spoofing
  return req.ip || 'unknown';
}

// Project status is a controlled field: only administrators and financial
// controllers may set or change it (all other roles create/edit active projects).
async function canControlProjectStatus(user?: { role?: string | null } | null): Promise<boolean> {
  return can(user, 'projects.control_status');
}

// Generate WCS Excel export for purchase orders
async function generateWCSExport(purchaseOrderData: any): Promise<Buffer> {
  // Extract data from the purchase order object
  const { poNumber, requisition, project, supplier, depot, items, requestedBy } = purchaseOrderData;
  
  // Add header row
  const headerRow = [
    'PO NUMBER',
    'Item Description', 
    'Supplier Name',
    'Requisition Number',
    'Requested By',
    'Requested Date',
    'Delivery Date',
    'Space',
    'Quantity',
    'Unit',
    'Unit Price'
  ];
  
  // Prepare the data rows in WCS format - each item gets its own row with all columns
  const dataRows = items.map((item: any) => [
    poNumber || '', // PO NUMBER
    item.description || '', // Item Description  
    supplier?.name || '', // Supplier Name
    requisition?.requisitionNumber || '', // Requisition Number
    requestedBy ? `${requestedBy.firstName || ''} ${requestedBy.lastName || ''}`.trim() : '', // Requested By
    requisition?.requestDate ? formatDate(requisition.requestDate) : '', // Requested Date
    requisition?.deliveryDate ? formatDate(requisition.deliveryDate) : '', // Delivery Date
    '', // Space (empty column as specified)
    item.quantity || 0, // Quantity
    item.unit || '', // Unit
    parseFloat(item.unitPrice || 0).toFixed(2) // Unit Price without £ symbol
  ]);
  
  // Combine header and data rows
  const allRows = [headerRow, ...dataRows];
  
  // Create a new workbook and worksheet
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet(allRows);
  
  // Add the worksheet to the workbook
  XLSX.utils.book_append_sheet(workbook, worksheet, "WCS Export");
  
  // Write the workbook to a buffer
  const excelBuffer = XLSX.write(workbook, { 
    type: 'buffer', 
    bookType: 'xlsx' 
  });
  
  return excelBuffer;
}

/**
 * Load the project delivery location selected on a requisition, if any.
 * The PDF reads the site contact off this record, falling back to the project
 * default only when the selected location has no contact of its own.
 */
async function loadDeliveryAddressRecord(
  requisition: { projectDeliveryAddressId?: number | null } | null | undefined
) {
  if (!requisition?.projectDeliveryAddressId) return null;
  try {
    return (await storage.getProjectDeliveryAddress(requisition.projectDeliveryAddressId)) || null;
  } catch (error) {
    console.error('Error loading project delivery address for PDF:', error);
    return null;
  }
}

// Site managers rank one above requesters, so they also get requester-targeted updates.
function changelogTargetsRole(affectedRoles: string[], role: string): boolean {
  return affectedRoles.includes('all') || affectedRoles.includes(role) ||
    (role === 'site_manager' && affectedRoles.includes('requester'));
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Add error logging middleware before all routes
  app.use(ErrorLogger.responseLogger());
  
  // Auth middleware
  await setupAuth(app);

  // Company selection, switching and admin management
  registerCompanyRoutes(app, isAuthenticated);

  // Version endpoint — no auth required, used for deployment reload detection
  const DEPLOY_ID = Date.now().toString();
  app.get('/api/version', (_req, res) => {
    res.json({ deployId: DEPLOY_ID });
  });

  // Public legal pages — required by the QuickBooks (Intuit Developer) app
  // review checklist for EULA / privacy policy URLs. No auth required.
  const legalPageStyles = `
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; max-width: 760px; margin: 0 auto; padding: 40px 24px; color: #1f2937; line-height: 1.6; }
      h1 { font-size: 1.75rem; margin-bottom: 0.25rem; }
      h2 { font-size: 1.2rem; margin-top: 2rem; }
      .updated { color: #6b7280; font-size: 0.875rem; margin-bottom: 2rem; }
      a { color: #2563eb; }
    </style>`;

  app.get('/legal/eula', (_req, res) => {
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>End-User License Agreement — Civcon Office</title>${legalPageStyles}</head><body>
      <h1>End-User License Agreement</h1>
      <p class="updated">Last updated: 21 July 2026</p>
      <p>This End-User License Agreement ("Agreement") governs use of Civcon Office (the "App"), an internal procurement and project management application operated by Civcon Civils Ltd ("Civcon", "we", "us") for its employees, contractors, and authorised suppliers ("Users").</p>
      <h2>1. Access</h2>
      <p>Access to the App is granted solely to individuals authorised by Civcon. Accounts are personal and must not be shared. Civcon may suspend or revoke access at any time.</p>
      <h2>2. Permitted use</h2>
      <p>The App may be used only for legitimate Civcon business purposes, including creating and approving requisitions, purchase orders, supplier and project records, and related accounting integrations (including QuickBooks Online).</p>
      <h2>3. Data</h2>
      <p>Users must enter accurate information and must not upload unlawful, infringing, or confidential third-party data without authorisation. See our <a href="/legal/privacy">Privacy Policy</a> for how data is handled.</p>
      <h2>4. Integrations</h2>
      <p>Where the App connects to third-party services such as QuickBooks Online, use of those services remains subject to the relevant third party's own terms in addition to this Agreement.</p>
      <h2>5. No warranty</h2>
      <p>The App is provided "as is" for internal business use without warranty of any kind, to the maximum extent permitted by law.</p>
      <h2>6. Contact</h2>
      <p>Questions about this Agreement can be sent to <a href="mailto:procurement@civconcivils.co.uk">procurement@civconcivils.co.uk</a>.</p>
    </body></html>`);
  });

  app.get('/legal/privacy', (_req, res) => {
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Privacy Policy — Civcon Office</title>${legalPageStyles}</head><body>
      <h1>Privacy Policy</h1>
      <p class="updated">Last updated: 21 July 2026</p>
      <p>This Privacy Policy explains how Civcon Office (the "App"), operated by Civcon Civils Ltd ("Civcon", "we", "us"), collects and uses information. The App is an internal system used by Civcon staff and authorised suppliers — it is not offered to the general public.</p>
      <h2>1. Information we collect</h2>
      <p>Account details (name, work email, role), records you create in the App (projects, suppliers, requisitions, purchase orders, subcontractor and compliance records), and technical data such as login timestamps and audit logs.</p>
      <h2>2. Accounting integration</h2>
      <p>Where an administrator connects the App to QuickBooks Online, the App exchanges OAuth tokens with Intuit and may synchronise procurement and supplier records with the connected QuickBooks company, strictly for Civcon's own accounting purposes. Only the OAuth access/refresh tokens and the resulting business records are shared — Intuit account credentials are never seen or stored by the App.</p>
      <h2>3. How we use information</h2>
      <p>To operate procurement workflows, approvals, supplier and compliance management, email notifications, and financial/accounting reconciliation.</p>
      <h2>4. Storage and security</h2>
      <p>Data is stored in a managed PostgreSQL database with access restricted to authorised Civcon personnel. OAuth tokens are stored server-side and are never exposed to the browser.</p>
      <h2>5. Retention</h2>
      <p>Data is retained for as long as needed for Civcon's business, compliance, and accounting record-keeping obligations.</p>
      <h2>6. Your rights</h2>
      <p>Civcon employees and contractors with questions about their data, or requests to access or correct it, should contact <a href="mailto:procurement@civconcivils.co.uk">procurement@civconcivils.co.uk</a>.</p>
      <h2>7. Contact</h2>
      <p><a href="mailto:procurement@civconcivils.co.uk">procurement@civconcivils.co.uk</a></p>
    </body></html>`);
  });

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
    const provided = req.header('x-cron-secret');
    if (provided !== expected) {
      res.status(401).json({ message: 'Unauthorized' });
      return false;
    }
    return true;
  }

  // Cron jobs run outside any request, so they act on each active company in turn.
  async function forEachCompany<T>(job: () => Promise<T>): Promise<Record<string, T>> {
    const results: Record<string, T> = {};
    for (const company of await listActiveCompanySummaries()) {
      results[company.code] = await runWithCompany(company.id, job);
    }
    return results;
  }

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

  app.post('/api/internal/cron/dvsa-refresh', async (req, res) => {
    if (!requireCronSecret(req, res)) return;
    try {
      const windowDays = req.body?.windowDays && Number.isFinite(Number(req.body.windowDays))
        ? Number(req.body.windowDays)
        : undefined;
      await forEachCompany(() => refreshAllVehicleMot({ onlyExpiringWithinDays: windowDays }));
      res.json({ ok: true });
    } catch (err) {
      console.error('[cron] dvsa refresh failed:', err);
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // Keeps the QuickBooks connection alive indefinitely — refreshes the OAuth
  // token before it expires so admin/finance never see a disconnected state.
  // Schedule this on the same external cron as the endpoints above; daily is
  // ample, because each refresh renews the 100-day refresh token window.
  app.post('/api/internal/cron/quickbooks-refresh', async (req, res) => {
    if (!requireCronSecret(req, res)) return;
    try {
      // Each company has its own connection; companies that never connected are skipped.
      const companies = await forEachCompany(() => ensureQuickBooksTokenFresh());
      const result = Object.values(companies).some(r => r.connected)
        ? { connected: true as const, companies }
        : { connected: false as const };
      if (!result.connected) {
        // Report a missing connection as a failure so the scheduler alerts on it.
        // A refresh *error* already 500s, but a revoked or never-established
        // connection would otherwise return success every day forever and the
        // breakage would only surface when a user opened the project form.
        //
        // 409 rather than 503: this needs an admin to reconnect, so it is not
        // worth a cron runner retrying. It also matches the 409 that
        // /api/quickbooks/customers returns for the same condition, and keeps
        // this distinct from the 503 requireCronSecret uses for a missing
        // CRON_SECRET.
        return res.status(409).json({
          ok: false,
          connected: false,
          error: 'QuickBooks is not connected — an admin needs to reconnect it in Settings',
        });
      }
      res.json({ ok: true, ...result });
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

      // Update lastSeenAt so online presence is tracked at 2-minute resolution
      await storage.updateUser(req.user.id, { lastSeenAt: new Date() });

      // Return session timeout configuration (30 minutes in milliseconds)
      const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
      const WARNING_BEFORE_MS = 5 * 60 * 1000; // 5 minutes before timeout

      res.json({
        success: true,
        sessionTimeout: SESSION_TIMEOUT_MS,
        warningBefore: WARNING_BEFORE_MS,
        serverTime: Date.now()
      });
    } catch (error) {
      console.error("Error in session heartbeat:", error);
      res.status(500).json({ message: "Failed to extend session" });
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
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Delete all sessions for this user
      const deletedCount = await storage.deleteUserSessions(targetUserId);
      
      console.log(`Admin ${req.user.email} force logged out user ${targetUser.email} (${deletedCount} sessions deleted)`);
      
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
      
      // Check if email already exists
      const existingUser = await storage.getUserByEmail(req.body.email);
      if (existingUser) {
        await ErrorLogger.logError('Email already in use for user creation', 
          req.user?.id, req.user?.email, req.originalUrl, { 
          endpoint: req.path, method: req.method, statusCode: 400, requestBody: { email: req.body.email }
        });
        return res.status(400).json({ message: "Email already in use" });
      }
      
      const { companyIds: rawCompanyIds, ...body } = req.body;
      const companyIdsParsed = userCompanyIdsSchema.safeParse(rawCompanyIds);
      if (!companyIdsParsed.success) {
        return res.status(400).json({ message: "Invalid company selection" });
      }
      // Default to the company the admin is working in.
      const companyIds = companyIdsParsed.data ?? [currentCompanyId()];

      // Hash the password
      const hashedPassword = await hashPassword(body.password);
      
      // Create the user
      const userData = {
        ...body,
        password: hashedPassword,
      };
      
      const newUser = await storage.createUser(userData);
      await setUserCompanies(newUser.id, companyIds);
      
      // Don't send password back to client
      const { password, ...userWithoutPassword } = newUser;
      res.status(201).json({ ...userWithoutPassword, companyIds });
    } catch (error) {
      console.error("Error creating user:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500, requestBody: req.body 
      });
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
      
      const { companyIds: rawCompanyIds, ...body } = req.body;
      const companyIdsParsed = userCompanyIdsSchema.safeParse(rawCompanyIds);
      if (!companyIdsParsed.success) {
        return res.status(400).json({ message: "Invalid company selection" });
      }
      if (userId === req.user.id && companyIdsParsed.data?.length === 0) {
        return res.status(400).json({ message: "You can't remove your own access to every company" });
      }
      let userData = { ...body };
      
      // If password is provided and not empty, hash it
      if (userData.password && userData.password.trim() !== '') {
        console.log(`Updating password for user ${userId}`);
        userData.password = await hashPassword(userData.password);
        console.log('Password hashed successfully');
      } else {
        // Remove password field if it's empty or undefined
        console.log(`No password update for user ${userId} - removing password field`);
        delete userData.password;
      }
      
      // Remove confirmPassword field as it's not in the database
      delete userData.confirmPassword;
      
      // Update the user
      console.log('Updating user with data:', { ...userData, password: userData.password ? '[REDACTED]' : undefined });
      const updatedUser = await storage.updateUser(userId, userData);
      
      if (!updatedUser) {
        console.error('Failed to update user - no user returned from storage');
        return res.status(500).json({ message: "Failed to update user" });
      }
      
      console.log('User updated successfully:', updatedUser.id);
      if (companyIdsParsed.data) {
        await setUserCompanies(userId, companyIdsParsed.data);
      }
      
      // Don't send password back to client
      const { password, ...userWithoutPassword } = updatedUser;
      res.json(userWithoutPassword);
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
      
      // Don't allow deleting yourself
      if (userId === req.user.id) {
        return res.status(400).json({ message: "Cannot delete your own account" });
      }
      
      // Delete the user
      const success = await storage.deleteUser(userId);
      
      if (!success) {
        return res.status(500).json({ message: "Failed to delete user" });
      }
      
      res.json({ message: "User deleted successfully" });
    } catch (error) {
      console.error("Error deleting user:", error);
      res.status(500).json({ message: "Failed to delete user" });
    }
  });

  // Project routes
  app.get('/api/projects', isAuthenticated, requirePermission('projects.view'), async (_req, res) => {
    try {
      const projects = await storage.getProjects();
      res.json(projects);
    } catch (error) {
      console.error("Error fetching projects:", error);
      res.status(500).json({ message: "Failed to fetch projects" });
    }
  });

  app.get('/api/projects/:id', isAuthenticated, requirePermission('projects.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const project = await storage.getProject(id);
      if (!project) {
        return res.status(404).json({ message: "Project not found" });
      }
      
      res.json(project);
    } catch (error) {
      console.error("Error fetching project:", error);
      res.status(500).json({ message: "Failed to fetch project" });
    }
  });

  app.post('/api/projects', isAuthenticated, requirePermission('projects.create'), async (req: any, res) => {
    try {
      console.log('POST /api/projects - Request body:', req.body);
      console.log('User ID:', req.user?.id);

      // Projects should not be tied to users, just create them in the system
      const projectData = insertProjectSchema.parse(req.body);

      // Only admins and financial controllers may set a non-active status
      if (!(await canControlProjectStatus(req.user)) && projectData.status && projectData.status !== 'active') {
        return res.status(403).json({
          message: "Only administrators and financial controllers can set a project status other than active",
        });
      }
      console.log('Parsed project data:', projectData);
      
      const project = await storage.createProject(projectData);
      console.log('Created project:', project);
      
      // Automatically add all existing suppliers to this new project as preferred (enabled by default)
      const allSuppliers = await storage.getSuppliers();
      const preferredSupplierPromises = allSuppliers.map(supplier => 
        storage.addProjectPreferredSupplier({
          projectId: project.id,
          supplierId: supplier.id,
          isEnabled: true
        })
      );
      
      await Promise.all(preferredSupplierPromises);
      
      res.status(201).json(project);
    } catch (error) {
      if (error instanceof ZodError) {
        console.error('Validation error:', fromZodError(error).message);
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating project:", error);
      const errMsg = error instanceof Error ? error.message : String(error);
      console.error("Error details:", errMsg);
      res.status(500).json({ message: "Failed to create project", error: errMsg });
    }
  });

  app.put('/api/projects/:id', isAuthenticated, requirePermission('projects.edit'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const projectData = insertProjectSchema.partial().parse(req.body);

      // Only admins and financial controllers can change a project's status
      if (projectData.status !== undefined && !(await canControlProjectStatus((req as any).user))) {
        const existing = await storage.getProject(id);
        if (!existing) {
          return res.status(404).json({ message: "Project not found" });
        }
        if (existing.status !== projectData.status) {
          return res.status(403).json({
            message: "Only administrators and financial controllers can change the project status",
          });
        }
      }

      const updatedProject = await storage.updateProject(id, projectData);

      if (!updatedProject) {
        return res.status(404).json({ message: "Project not found" });
      }
      
      res.json(updatedProject);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating project:", error);
      res.status(500).json({ message: "Failed to update project" });
    }
  });

  app.delete('/api/projects/:id', isAuthenticated, requirePermission('projects.delete'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const deleted = await storage.deleteProject(id);
      
      if (!deleted) {
        return res.status(404).json({ message: "Project not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting project:", error);
      res.status(500).json({ message: "Failed to delete project" });
    }
  });

  // Project preferred suppliers routes
  app.get('/api/projects/:id/preferred-suppliers', isAuthenticated, requirePermission('projects.view'), async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      // Get existing preferred suppliers for this project
      const existingPreferredSuppliers = await storage.getProjectPreferredSuppliersWithDetails(projectId);
      
      // If no preferred suppliers exist, automatically create them for all suppliers (enabled by default)
      if (existingPreferredSuppliers.length === 0) {
        const allSuppliers = await storage.getSuppliers();
        
        // Create preferred supplier entries for all suppliers (enabled by default)
        const preferredSupplierPromises = allSuppliers.map(supplier => 
          storage.addProjectPreferredSupplier({
            projectId,
            supplierId: supplier.id,
            isEnabled: true
          })
        );
        
        await Promise.all(preferredSupplierPromises);
        
        // Return the newly created preferred suppliers
        const newPreferredSuppliers = await storage.getProjectPreferredSuppliersWithDetails(projectId);
        res.json(newPreferredSuppliers);
      } else {
        // Check if any new suppliers have been added since the last time
        const allSuppliers = await storage.getSuppliers();
        const existingSupplierIds = existingPreferredSuppliers.map(ps => ps.supplier.id);
        const newSuppliers = allSuppliers.filter(supplier => !existingSupplierIds.includes(supplier.id));
        
        // Add any new suppliers as preferred (enabled by default)
        if (newSuppliers.length > 0) {
          const newPreferredSupplierPromises = newSuppliers.map(supplier => 
            storage.addProjectPreferredSupplier({
              projectId,
              supplierId: supplier.id,
              isEnabled: true
            })
          );
          
          await Promise.all(newPreferredSupplierPromises);
          
          // Return updated preferred suppliers
          const updatedPreferredSuppliers = await storage.getProjectPreferredSuppliersWithDetails(projectId);
          res.json(updatedPreferredSuppliers);
        } else {
          // Return existing preferred suppliers
          res.json(existingPreferredSuppliers);
        }
      }
    } catch (error) {
      console.error("Error fetching project preferred suppliers:", error);
      res.status(500).json({ message: "Failed to fetch project preferred suppliers" });
    }
  });

  app.post('/api/projects/:id/preferred-suppliers', isAuthenticated, requirePermission('projects.manage_suppliers'), async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const data = insertProjectPreferredSuppliersSchema.parse({
        ...req.body,
        projectId
      });
      
      const preferredSupplier = await storage.addProjectPreferredSupplier(data);
      res.status(201).json(preferredSupplier);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error adding project preferred supplier:", error);
      res.status(500).json({ message: "Failed to add project preferred supplier" });
    }
  });

  app.put('/api/projects/preferred-suppliers/:id', isAuthenticated, requirePermission('projects.manage_suppliers'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid preferred supplier ID" });
      }
      
      const data = insertProjectPreferredSuppliersSchema.partial().parse(req.body);
      const updatedPreferredSupplier = await storage.updateProjectPreferredSupplier(id, data);
      
      if (!updatedPreferredSupplier) {
        return res.status(404).json({ message: "Preferred supplier not found" });
      }
      
      res.json(updatedPreferredSupplier);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating project preferred supplier:", error);
      res.status(500).json({ message: "Failed to update project preferred supplier" });
    }
  });

  app.delete('/api/projects/preferred-suppliers/:id', isAuthenticated, requirePermission('projects.manage_suppliers'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid preferred supplier ID" });
      }
      
      const deleted = await storage.removeProjectPreferredSupplier(id);
      
      if (!deleted) {
        return res.status(404).json({ message: "Preferred supplier not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting project preferred supplier:", error);
      res.status(500).json({ message: "Failed to delete project preferred supplier" });
    }
  });

  // Project Delivery Address routes
  app.get('/api/projects/:id/delivery-addresses', isAuthenticated, requirePermission('projects.view'), async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      console.log(`Fetching delivery addresses for project ID: ${projectId}`);
      const addresses = await storage.getProjectDeliveryAddresses(projectId);
      console.log(`Found ${addresses.length} addresses for project ${projectId}:`, addresses.map(a => ({ id: a.id, projectId: a.projectId, name: a.name })));
      res.json(addresses);
    } catch (error) {
      console.error("Error fetching project delivery addresses:", error);
      res.status(500).json({ message: "Failed to fetch project delivery addresses" });
    }
  });

  app.get('/api/projects/delivery-addresses/:id', isAuthenticated, requirePermission('projects.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid delivery address ID" });
      }
      
      const address = await storage.getProjectDeliveryAddress(id);
      if (!address) {
        return res.status(404).json({ message: "Delivery address not found" });
      }
      
      res.json(address);
    } catch (error) {
      console.error("Error fetching delivery address:", error);
      res.status(500).json({ message: "Failed to fetch delivery address" });
    }
  });

  app.post('/api/projects/:id/delivery-addresses', isAuthenticated, requirePermission('projects.manage_delivery'), async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const addressData = { ...req.body, projectId };
      const validatedData = insertProjectDeliveryAddressSchema.parse(addressData);
      
      const address = await storage.createProjectDeliveryAddress(validatedData);
      res.status(201).json(address);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating delivery address:", error);
      res.status(500).json({ message: "Failed to create delivery address" });
    }
  });

  app.put('/api/projects/delivery-addresses/:id', isAuthenticated, requirePermission('projects.manage_delivery'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid delivery address ID" });
      }
      
      const addressData = insertProjectDeliveryAddressSchema.partial().parse(req.body);
      const updatedAddress = await storage.updateProjectDeliveryAddress(id, addressData);
      
      if (!updatedAddress) {
        return res.status(404).json({ message: "Delivery address not found" });
      }
      
      res.json(updatedAddress);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating delivery address:", error);
      res.status(500).json({ message: "Failed to update delivery address" });
    }
  });

  app.delete('/api/projects/delivery-addresses/:id', isAuthenticated, requirePermission('projects.manage_delivery'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid delivery address ID" });
      }
      
      const deleted = await storage.deleteProjectDeliveryAddress(id);
      
      if (!deleted) {
        return res.status(404).json({ message: "Delivery address not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting delivery address:", error);
      res.status(500).json({ message: "Failed to delete delivery address" });
    }
  });

  // Supplier routes
  app.get('/api/suppliers', isAuthenticated, requirePermission('suppliers.view'), createCacheMiddleware({ maxAge: 120 }), async (req: any, res) => {
    try {
      const { search } = req.query;
      
      // If search term is provided, use search, otherwise return all suppliers
      const suppliers = search 
        ? await storage.searchSuppliers(search) 
        : await storage.getSuppliers();
        
      res.json(suppliers);
    } catch (error) {
      console.error("Error fetching suppliers:", error);
      res.status(500).json({ message: "Failed to fetch suppliers" });
    }
  });

  app.get('/api/suppliers/:id', isAuthenticated, requirePermission('suppliers.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const supplier = await storage.getSupplier(id);
      if (!supplier) {
        return res.status(404).json({ message: "Supplier not found" });
      }
      
      res.json(supplier);
    } catch (error) {
      console.error("Error fetching supplier:", error);
      res.status(500).json({ message: "Failed to fetch supplier" });
    }
  });

  app.post('/api/suppliers', isAuthenticated, requirePermission('suppliers.create'), async (req: any, res) => {
    try {
      // Suppliers should not be tied to users, just create them in the system
      const supplierData = insertSupplierSchema.parse(req.body);
      
      // P3: Server-side duplicate email detection
      const allSuppliers = await storage.getSuppliers();
      const duplicateEmailSupplier = allSuppliers.find(
        s => s.email.toLowerCase() === supplierData.email.toLowerCase()
      );
      
      if (duplicateEmailSupplier) {
        return res.status(409).json({
          message: `This email is already used by "${duplicateEmailSupplier.name}". Would you like to merge these suppliers instead?`,
          isDuplicate: true,
          existingSupplier: {
            id: duplicateEmailSupplier.id,
            name: duplicateEmailSupplier.name
          }
        });
      }
      
      const supplier = await storage.createSupplier(supplierData);
      
      // Note: Removed automatic change tracking for business operations
      // Only system changes (features, bug fixes, etc.) should be tracked
      
      // Create initial depot using supplier's contact details as main depot
      const initialDepotData = {
        supplierId: supplier.id,
        name: `${supplier.name} - Main`,
        address: supplier.address,
        email: supplier.email,
        phone: supplier.phone || "",
        contactPerson: supplier.contactPerson || "",
        isMain: true
      };
      
      await storage.createSupplierDepot(initialDepotData);
      
      // Automatically add this new supplier to all existing projects as preferred (enabled by default)
      const allProjects = await storage.getProjects();
      const preferredSupplierPromises = allProjects.map(project => 
        storage.addProjectPreferredSupplier({
          projectId: project.id,
          supplierId: supplier.id,
          isEnabled: true
        })
      );
      
      await Promise.all(preferredSupplierPromises);
      
      invalidateCache('/api/suppliers');
      invalidateCache('/api/dashboard');
      res.status(201).json(supplier);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating supplier:", error);
      res.status(500).json({ message: "Failed to create supplier" });
    }
  });

  app.put('/api/suppliers/:id', isAuthenticated, requirePermission('suppliers.edit'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const supplierData = insertSupplierSchema.partial().parse(req.body);
      
      // P3: Server-side duplicate email detection (if email is being updated)
      if (supplierData.email) {
        const allSuppliers = await storage.getSuppliers();
        const duplicateEmailSupplier = allSuppliers.find(
          s => s.email.toLowerCase() === supplierData.email!.toLowerCase() && s.id !== id
        );
        
        if (duplicateEmailSupplier) {
          return res.status(409).json({
            message: `This email is already used by "${duplicateEmailSupplier.name}". Would you like to merge these suppliers instead?`,
            isDuplicate: true,
            existingSupplier: {
              id: duplicateEmailSupplier.id,
              name: duplicateEmailSupplier.name
            }
          });
        }
      }
      
      const updatedSupplier = await storage.updateSupplier(id, supplierData, {
        userId: req.user!.id,
        ipAddress: getClientIp(req),
        userAgent: req.get('User-Agent'),
        changeReason: req.body.changeReason
      });
      
      if (!updatedSupplier) {
        return res.status(404).json({ message: "Supplier not found" });
      }
      
      // Change tracking disabled - trackChange function not available
      
      // Check if supplier has a main depot, if not create one with updated details
      const existingDepots = await storage.getSupplierDepots(id);
      const mainDepot = existingDepots.find(depot => depot.isMain);
      
      if (!mainDepot && updatedSupplier.address && updatedSupplier.email) {
        // Create main depot if it doesn't exist
        const initialDepotData = {
          supplierId: id,
          name: `${updatedSupplier.name} - Main`,
          address: updatedSupplier.address,
          email: updatedSupplier.email,
          phone: updatedSupplier.phone || "",
          contactPerson: updatedSupplier.contactPerson || "",
          isMain: true
        };
        await storage.createSupplierDepot(initialDepotData);
      } else if (mainDepot) {
        // Update main depot with new supplier contact details
        const updatedDepotData: any = {};
        if (supplierData.address) updatedDepotData.address = supplierData.address;
        if (supplierData.email) updatedDepotData.email = supplierData.email;
        if (supplierData.phone !== undefined) updatedDepotData.phone = supplierData.phone || "";
        if (supplierData.contactPerson !== undefined) updatedDepotData.contactPerson = supplierData.contactPerson || "";
        
        if (Object.keys(updatedDepotData).length > 0) {
          await storage.updateSupplierDepot(mainDepot.id, updatedDepotData);
        }
      }
      
      invalidateCache('/api/suppliers');
      invalidateCache('/api/dashboard');
      res.json(updatedSupplier);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating supplier:", error);
      res.status(500).json({ message: "Failed to update supplier" });
    }
  });

  app.delete('/api/suppliers/:id', isAuthenticated, requirePermission('suppliers.delete'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const confirmed = req.query.confirmed === 'true';
      const result = await storage.deleteSupplier(id, confirmed);
      
      if (result.requiresConfirmation) {
        return res.status(400).json({ 
          message: result.message,
          requiresConfirmation: true
        });
      }
      
      if (!result.success) {
        return res.status(404).json({ message: "Supplier not found" });
      }
      
      invalidateCache('/api/suppliers');
      invalidateCache('/api/dashboard');
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting supplier:", error);
      res.status(500).json({ message: "Failed to delete supplier" });
    }
  });

  // Supplier audit trail routes
  app.get('/api/suppliers/audit-trail', isAuthenticated, async (req, res) => {
    try {
      // Check if user is admin or finance (FC outranks finance — included)
      if (!(await can(req.user, 'suppliers.audit_trail'))) {
        return res.status(403).json({ message: "Admin or finance access required" });
      }

      const supplierId = req.query.supplierId ? parseInt(req.query.supplierId as string) : undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;
      
      const auditTrail = await storage.getSupplierAuditTrail(supplierId, limit);
      res.json(auditTrail);
    } catch (error) {
      console.error("Error fetching supplier audit trail:", error);
      res.status(500).json({ message: "Failed to fetch audit trail" });
    }
  });

  // Supplier merge preview route
  app.get('/api/suppliers/:id/merge-preview', isAuthenticated, async (req, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'suppliers.merge'))) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }

      const preview = await storage.getMergePreview(supplierId);
      res.json(preview);
    } catch (error) {
      console.error("Error getting merge preview:", error);
      res.status(500).json({ message: "Failed to get merge preview" });
    }
  });

  // Supplier merge route
  app.post('/api/suppliers/merge', isAuthenticated, async (req, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'suppliers.merge'))) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const { keepSupplierId, transferSupplierId } = req.body;

      if (!keepSupplierId || !transferSupplierId || keepSupplierId === transferSupplierId) {
        return res.status(400).json({ message: "Invalid supplier IDs for merge" });
      }

      // Verify both suppliers exist
      const keepSupplier = await storage.getSupplier(keepSupplierId);
      const transferSupplier = await storage.getSupplier(transferSupplierId);

      if (!keepSupplier || !transferSupplier) {
        return res.status(404).json({ message: "One or both suppliers not found" });
      }

      await storage.mergeSuppliers(keepSupplierId, transferSupplierId);
      
      res.json({ 
        message: `Successfully merged suppliers. All data transferred from ${transferSupplier.name} to ${keepSupplier.name}.` 
      });
    } catch (error) {
      console.error("Error merging suppliers:", error);
      res.status(500).json({ message: "Failed to merge suppliers" });
    }
  });
  
  // Supplier Depot routes
  app.get('/api/suppliers/:id/depots', isAuthenticated, requirePermission('suppliers.view'), async (req, res) => {
    try {
      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const depots = await storage.getSupplierDepots(supplierId);
      res.json(depots);
    } catch (error) {
      console.error("Error fetching supplier depots:", error);
      res.status(500).json({ message: "Failed to fetch supplier depots" });
    }
  });

  app.post('/api/suppliers/:id/depots', isAuthenticated, requirePermission('suppliers.manage_depots'), async (req, res) => {
    try {
      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const depotData = insertSupplierDepotSchema.parse({
        ...req.body,
        supplierId
      });
      
      const newDepot = await storage.createSupplierDepot(depotData);
      res.status(201).json(newDepot);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating supplier depot:", error);
      res.status(500).json({ message: "Failed to create supplier depot" });
    }
  });

  app.get('/api/supplier-depots/:id', isAuthenticated, requirePermission('suppliers.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid depot ID" });
      }
      
      const depot = await storage.getSupplierDepot(id);
      if (!depot) {
        return res.status(404).json({ message: "Supplier depot not found" });
      }
      
      res.json(depot);
    } catch (error) {
      console.error("Error fetching supplier depot:", error);
      res.status(500).json({ message: "Failed to fetch supplier depot" });
    }
  });

  app.put('/api/supplier-depots/:id', isAuthenticated, requirePermission('suppliers.manage_depots'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid depot ID" });
      }
      
      const depotData = insertSupplierDepotSchema.partial().parse(req.body);
      const updatedDepot = await storage.updateSupplierDepot(id, depotData);
      
      if (!updatedDepot) {
        return res.status(404).json({ message: "Supplier depot not found" });
      }
      
      res.json(updatedDepot);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating supplier depot:", error);
      res.status(500).json({ message: "Failed to update supplier depot" });
    }
  });

  app.delete('/api/supplier-depots/:id', isAuthenticated, requirePermission('suppliers.manage_depots'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid depot ID" });
      }
      
      const success = await storage.deleteSupplierDepot(id);
      if (!success) {
        return res.status(404).json({ message: "Supplier depot not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting supplier depot:", error);
      res.status(500).json({ message: "Failed to delete supplier depot" });
    }
  });
  
  // Supplier Items routes
  app.get('/api/suppliers/:id/items', isAuthenticated, requirePermission('suppliers.view'), async (req, res) => {
    try {
      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const items = await storage.getSupplierItems(supplierId);
      res.json(items);
    } catch (error) {
      console.error("Error fetching supplier items:", error);
      res.status(500).json({ message: "Failed to fetch supplier items" });
    }
  });
  
  app.post('/api/suppliers/:id/items', isAuthenticated, requirePermission('suppliers.manage_items'), async (req, res) => {
    try {
      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const itemData = {
        ...req.body,
        supplierId
      };
      
      const newItem = await storage.createSupplierItem(itemData);
      
      // Broadcast catalog update to all connected clients
      if ((global as any).broadcast) {
        (global as any).broadcast({
          type: 'catalog_updated',
          action: 'created',
          itemId: newItem.id
        });
      }
      
      res.status(201).json(newItem);
    } catch (error) {
      console.error("Error creating supplier item:", error);
      res.status(500).json({ message: "Failed to create supplier item" });
    }
  });
  
  app.put('/api/supplier-items/:id', isAuthenticated, requirePermission('suppliers.manage_items'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid item ID" });
      }
      
      const updatedItem = await storage.updateSupplierItem(id, req.body);
      if (!updatedItem) {
        return res.status(404).json({ message: "Supplier item not found" });
      }
      
      // Broadcast catalog update to all connected clients
      if ((global as any).broadcast) {
        (global as any).broadcast({
          type: 'catalog_updated',
          action: 'updated',
          itemId: id
        });
      }
      
      res.json(updatedItem);
    } catch (error) {
      console.error("Error updating supplier item:", error);
      res.status(500).json({ message: "Failed to update supplier item" });
    }
  });
  
  app.delete('/api/supplier-items/:id', isAuthenticated, requirePermission('suppliers.manage_items'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid item ID" });
      }
      
      const success = await storage.deleteSupplierItem(id);
      if (!success) {
        return res.status(404).json({ message: "Supplier item not found" });
      }
      
      // Broadcast catalog update to all connected clients
      if ((global as any).broadcast) {
        (global as any).broadcast({
          type: 'catalog_updated',
          action: 'deleted',
          itemId: id
        });
      }
      
      res.sendStatus(204);
    } catch (error) {
      console.error("Error deleting supplier item:", error);
      res.status(500).json({ message: "Failed to delete supplier item" });
    }
  });

  // Global catalog route - get paginated items from all suppliers
  app.get('/api/catalog/items', isAuthenticated, requirePermission('catalog.view'), async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 25;
      const offset = parseInt(req.query.offset as string) || 0;
      const search = req.query.search as string | undefined;

      const result = await storage.getCatalogItemsPaginated({
        limit,
        offset,
        search
      });

      res.json(result);
    } catch (error) {
      console.error("Error fetching catalog items:", error);
      res.status(500).json({ message: "Failed to fetch catalog items" });
    }
  });

  // Supplier export/import routes
  app.get('/api/suppliers/export', isAuthenticated, requirePermission('suppliers.import_export'), async (_req, res) => {
    try {
      const suppliers = await storage.getSuppliers();
      const csvData = suppliers.map(supplier => ({
        name: supplier.name,
        contactPerson: supplier.contactPerson || '',
        email: supplier.email || '',
        phone: supplier.phone || '',
        address: supplier.address || ''
      }));
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="suppliers.csv"');
      
      // Convert to CSV format
      const headers = ['Name', 'Contact Person', 'Email', 'Phone', 'Address'];
      const csvContent = [
        headers.join(','),
        ...csvData.map(row => [
          `"${row.name}"`,
          `"${row.contactPerson}"`,
          `"${row.email}"`,
          `"${row.phone}"`,
          `"${row.address}"`
        ].join(','))
      ].join('\n');
      
      res.send(csvContent);
    } catch (error) {
      console.error("Error exporting suppliers:", error);
      res.status(500).json({ message: "Failed to export suppliers" });
    }
  });

  app.post('/api/suppliers/import', isAuthenticated, requirePermission('suppliers.import_export'), async (req, res) => {
    try {
      const { suppliers } = req.body;
      
      if (!Array.isArray(suppliers)) {
        return res.status(400).json({ message: "Invalid import data format" });
      }
      
      const results = {
        imported: 0,
        errors: [] as string[]
      };
      
      for (const supplierData of suppliers) {
        try {
          const validatedData = insertSupplierSchema.parse(supplierData);
          await storage.createSupplier(validatedData);
          results.imported++;
        } catch (error) {
          if (error instanceof ZodError) {
            const validationError = fromZodError(error);
            results.errors.push(`Supplier "${supplierData.name || 'Unknown'}": ${validationError.message}`);
          } else {
            results.errors.push(`Supplier "${supplierData.name || 'Unknown'}": Failed to import`);
          }
        }
      }
      
      res.json(results);
    } catch (error) {
      console.error("Error importing suppliers:", error);
      res.status(500).json({ message: "Failed to import suppliers" });
    }
  });

  // Subcontractor routes
  app.get('/api/subcontractors', isAuthenticated, requirePermission('subcontractors.view'), async (_req, res) => {
    try {
      const subcontractors = await storage.getSubcontractors();
      res.json(subcontractors);
    } catch (error) {
      console.error("Error fetching subcontractors:", error);
      res.status(500).json({ message: "Failed to fetch subcontractors" });
    }
  });

  app.get('/api/subcontractors/:id', isAuthenticated, requirePermission('subcontractors.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      
      const subcontractor = await storage.getSubcontractor(id);
      if (!subcontractor) {
        return res.status(404).json({ message: "Subcontractor not found" });
      }
      
      res.json(subcontractor);
    } catch (error) {
      console.error("Error fetching subcontractor:", error);
      res.status(500).json({ message: "Failed to fetch subcontractor" });
    }
  });

  app.post('/api/subcontractors', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      console.log("Received subcontractor data:", JSON.stringify(req.body, null, 2));
      const validatedData = insertSubcontractorSchema.parse(req.body);
      const subcontractor = await storage.createSubcontractor(validatedData);
      res.status(201).json(subcontractor);
    } catch (error) {
      if (error instanceof ZodError) {
        console.error("Subcontractor validation error:", error.errors);
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error creating subcontractor:", error);
      res.status(500).json({ message: "Failed to create subcontractor" });
    }
  });

  app.put('/api/subcontractors/:id', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }

      const validatedData = insertSubcontractorSchema.partial().parse(req.body);
      const subcontractor = await storage.updateSubcontractor(id, validatedData);

      if (!subcontractor) {
        return res.status(404).json({ message: "Subcontractor not found" });
      }

      res.json(subcontractor);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error updating subcontractor:", error);
      res.status(500).json({ message: "Failed to update subcontractor" });
    }
  });

  app.delete('/api/subcontractors/:id', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      
      const deleted = await storage.deleteSubcontractor(id);
      
      if (!deleted) {
        return res.status(404).json({ message: "Subcontractor not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting subcontractor:", error);
      res.status(500).json({ message: "Failed to delete subcontractor" });
    }
  });

  // Subcontractor Certification routes
  app.get('/api/subcontractors/:id/certifications', isAuthenticated, requirePermission('subcontractors.view'), async (req, res) => {
    try {
      const subcontractorId = parseInt(req.params.id);
      if (isNaN(subcontractorId)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      
      const certifications = await storage.getSubcontractorCertifications(subcontractorId);
      res.json(certifications);
    } catch (error) {
      console.error("Error fetching certifications:", error);
      res.status(500).json({ message: "Failed to fetch certifications" });
    }
  });

  app.post('/api/subcontractors/:id/certifications', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const subcontractorId = parseInt(req.params.id);
      if (isNaN(subcontractorId)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      
      const certificationData = {
        ...req.body,
        subcontractorId
      };
      
      const validatedData = insertSubcontractorCertificationSchema.parse(certificationData);
      const certification = await storage.createSubcontractorCertification(validatedData);
      res.status(201).json(certification);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error creating certification:", error);
      res.status(500).json({ message: "Failed to create certification" });
    }
  });

  app.put('/api/subcontractor-certifications/:id', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid certification ID" });
      }

      const validatedData = insertSubcontractorCertificationSchema.partial().parse(req.body);
      const certification = await storage.updateSubcontractorCertification(id, validatedData);

      if (!certification) {
        return res.status(404).json({ message: "Certification not found" });
      }

      res.json(certification);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error updating certification:", error);
      res.status(500).json({ message: "Failed to update certification" });
    }
  });

  app.delete('/api/subcontractor-certifications/:id', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid certification ID" });
      }
      
      const success = await storage.deleteSubcontractorCertification(id);
      if (!success) {
        return res.status(404).json({ message: "Certification not found" });
      }
      
      res.sendStatus(204);
    } catch (error) {
      console.error("Error deleting certification:", error);
      res.status(500).json({ message: "Failed to delete certification" });
    }
  });

  // Add the route structure that the frontend expects
  app.delete('/api/subcontractors/:subcontractorId/certifications/:certificationId', isAuthenticated, requirePermission('subcontractors.manage'), async (req, res) => {
    try {
      const subcontractorId = parseInt(req.params.subcontractorId);
      const certificationId = parseInt(req.params.certificationId);
      
      if (isNaN(subcontractorId) || isNaN(certificationId)) {
        return res.status(400).json({ message: "Invalid subcontractor or certification ID" });
      }
      
      const success = await storage.deleteSubcontractorCertification(certificationId);
      if (!success) {
        return res.status(404).json({ message: "Certification not found" });
      }
      
      res.sendStatus(204);
    } catch (error) {
      console.error("Error deleting certification:", error);
      res.status(500).json({ message: "Failed to delete certification" });
    }
  });

  // Check subcontractor compliance status (insurance + certifications)
  app.get('/api/subcontractors/:id/compliance', isAuthenticated, requirePermission('subcontractors.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }
      const compliance = await storage.getSubcontractorComplianceStatus(id);
      res.json(compliance);
    } catch (error) {
      console.error("Error checking subcontractor compliance:", error);
      res.status(500).json({ message: "Failed to check compliance status" });
    }
  });

  // Email subcontractor about expired insurance
  app.post('/api/subcontractors/:id/email-insurance-reminder', isAuthenticated, requirePermission('subcontractors.send_reminders'), async (req: any, res) => {
    try {
      const subcontractorId = parseInt(req.params.id);
      if (isNaN(subcontractorId)) {
        return res.status(400).json({ message: "Invalid subcontractor ID" });
      }

      // Get subcontractor details
      const subcontractor = await storage.getSubcontractor(subcontractorId);
      if (!subcontractor) {
        return res.status(404).json({ message: "Subcontractor not found" });
      }

      if (!subcontractor.email) {
        return res.status(400).json({ message: "Subcontractor has no email address on file" });
      }

      // Check which insurances are expired or expiring soon
      const today = new Date();
      const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));

      const getExpiryStatus = (expiryDate: Date) => {
        const timeDiff = expiryDate.getTime() - today.getTime();
        const daysUntilExpiry = Math.ceil(timeDiff / (1000 * 3600 * 24));
        
        if (daysUntilExpiry < 0) {
          return { status: 'expired', daysUntilExpiry: Math.abs(daysUntilExpiry) };
        } else if (daysUntilExpiry <= 30) {
          return { status: 'expiring', daysUntilExpiry };
        } else {
          return { status: 'valid', daysUntilExpiry };
        }
      };

      const publicLiabilityStatus = getExpiryStatus(subcontractor.publicLiabilityExpiryDate);
      const employerLiabilityStatus = getExpiryStatus(subcontractor.employerLiabilityExpiryDate);

      // Get subcontractor certifications to check for expired ones
      const certifications = await storage.getSubcontractorCertifications(subcontractorId);
      const expiredCertifications = certifications.filter(cert => {
        if (!cert.expiryDate) return false;
        const certStatus = getExpiryStatus(new Date(cert.expiryDate));
        return certStatus.status === 'expired' || certStatus.status === 'expiring';
      });

      // Check if any insurance needs attention
      const hasExpiredInsurance = publicLiabilityStatus.status === 'expired' || employerLiabilityStatus.status === 'expired';
      const hasExpiringInsurance = publicLiabilityStatus.status === 'expiring' || employerLiabilityStatus.status === 'expiring';

      if (!hasExpiredInsurance && !hasExpiringInsurance && expiredCertifications.length === 0) {
        return res.status(400).json({ message: "No insurance or certification issues found - all are valid" });
      }

      // Generate email content based on insurance status
      let urgencyLevel = hasExpiredInsurance ? 'URGENT' : 'IMPORTANT';
      let subject = `${urgencyLevel}: Documents Required - ${subcontractor.name}`;

      let insuranceIssues: string[] = [];
      let certificationIssues: string[] = [];
      
      if (publicLiabilityStatus.status === 'expired') {
        insuranceIssues.push(`• Public Liability Insurance (Policy: ${subcontractor.publicLiabilityPolicyNumber}) - EXPIRED ${publicLiabilityStatus.daysUntilExpiry} days ago`);
      } else if (publicLiabilityStatus.status === 'expiring') {
        insuranceIssues.push(`• Public Liability Insurance (Policy: ${subcontractor.publicLiabilityPolicyNumber}) - Expires in ${publicLiabilityStatus.daysUntilExpiry} days`);
      }

      if (employerLiabilityStatus.status === 'expired') {
        insuranceIssues.push(`• Employer Liability Insurance (Policy: ${subcontractor.employerLiabilityPolicyNumber}) - EXPIRED ${employerLiabilityStatus.daysUntilExpiry} days ago`);
      } else if (employerLiabilityStatus.status === 'expiring') {
        insuranceIssues.push(`• Employer Liability Insurance (Policy: ${subcontractor.employerLiabilityPolicyNumber}) - Expires in ${employerLiabilityStatus.daysUntilExpiry} days`);
      }

      // Add expired/expiring certifications to separate list
      expiredCertifications.forEach(cert => {
        const certStatus = getExpiryStatus(new Date(cert.expiryDate));
        if (certStatus.status === 'expired') {
          certificationIssues.push(`• ${cert.certificationName} (ID: ${cert.certificationId}) - EXPIRED ${certStatus.daysUntilExpiry} days ago`);
        } else if (certStatus.status === 'expiring') {
          certificationIssues.push(`• ${cert.certificationName} (ID: ${cert.certificationId}) - Expires in ${certStatus.daysUntilExpiry} days`);
        }
      });

      const brandName = await companyName();
      const complianceEmail = await companyComplianceEmail();

      const formatDate = (date: Date) => {
        return date.toLocaleDateString('en-GB', { 
          day: '2-digit', 
          month: '2-digit', 
          year: 'numeric' 
        });
      };

      const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
            <h2 style="color: #dc3545; margin: 0;">Documents Required</h2>
            <p style="margin: 10px 0 0 0; color: #6c757d;">${htmlEscape(brandName)} - Compliance Team</p>
          </div>

          <div style="background-color: white; padding: 20px; border: 1px solid #dee2e6; border-radius: 8px;">
            <p>Dear ${htmlEscape(subcontractor.contactPerson || 'Sir/Madam')},</p>

            <p>I hope you're keeping well! We'd love to have you on board and continue working together — we just need a little help keeping our records up to date. It looks like some of your documentation needs to be renewed, and we'd be grateful if you could assist us with this.</p>

            ${insuranceIssues.length > 0 ? `
            <div style="background-color: ${hasExpiredInsurance ? '#f8d7da' : '#fff3cd'}; border-left: 4px solid ${hasExpiredInsurance ? '#dc3545' : '#ffc107'}; padding: 15px; margin: 20px 0;">
              <h3 style="margin: 0 0 10px 0; color: ${hasExpiredInsurance ? '#721c24' : '#856404'};">Insurance Items Needing Attention:</h3>
              ${insuranceIssues.map(issue => `<p style="margin: 5px 0;">${issue}</p>`).join('')}
            </div>
            ` : ''}

            ${certificationIssues.length > 0 ? `
            <div style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
              <h3 style="margin: 0 0 10px 0; color: #856404;">Certification Items Needing Attention:</h3>
              ${certificationIssues.map(issue => `<p style="margin: 5px 0;">${issue}</p>`).join('')}
            </div>
            ` : ''}

            <p><strong>What We'd Love From You:</strong></p>
            <p>Could you please send us updated documentation for the items above so we can keep everything in order? Here's what we'll need:</p>
            <ul>
              ${insuranceIssues.length > 0 ? '<li>Updated insurance certificates showing current coverage</li>' : ''}
              ${certificationIssues.length > 0 ? '<li>Updated certifications with current validity</li>' : ''}
              <li>Policy numbers and coverage amounts (for insurance)</li>
              <li>Certification IDs and validity periods (for certifications)</li>
              <li>New expiry dates</li>
              <li>Confirmation that coverage meets our minimum requirements</li>
            </ul>

            <p><strong>Minimum Coverage Requirements:</strong></p>
            <ul>
              <li>Public Liability Insurance: Minimum £10,000,000</li>
              <li>Employer Liability Insurance: Minimum £10,000,000</li>
            </ul>

            ${hasExpiredInsurance ?
              '<p style="background-color: #f8d7da; padding: 10px; border-radius: 4px; color: #721c24;"><strong>Please Note:</strong> We may need to pause work until valid insurance documentation has been received — we appreciate your understanding and prompt attention.</p>' :
              '<p style="background-color: #d1ecf1; padding: 10px; border-radius: 4px; color: #0c5460;"><strong>Friendly Reminder:</strong> To avoid any interruption to your work, it would be wonderful if you could send the updated documents before the expiry dates shown above.</p>'
            }

            <p><strong>How to Send Your Documents:</strong></p>
            <p>Could you please send your documents directly to our compliance team at: <a href="mailto:${htmlEscape(complianceEmail)}">${htmlEscape(complianceEmail)}</a></p>

            <p>If you have any questions at all or need anything clarified, please don't hesitate to get in touch — we're always happy to help.</p>

            <p>Thank you so much for your time and for your continued partnership with ${htmlEscape(brandName)}. We really do appreciate it!</p>

            <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #dee2e6;">
              <p style="margin: 0;"><strong>Warm regards,</strong></p>
              <p style="margin: 5px 0 0 0;">Compliance Team</p>
              <p style="margin: 0; color: #6c757d;">${htmlEscape(brandName)}</p>
              <p style="margin: 0; color: #6c757d;">Email: <a href="mailto:${htmlEscape(complianceEmail)}">${htmlEscape(complianceEmail)}</a></p>
            </div>
          </div>

          <div style="margin-top: 20px; padding: 15px; background-color: #f8f9fa; border-radius: 8px; text-align: center;">
            <p style="margin: 0; font-size: 12px; color: #6c757d;">
              This is an automated message. Please do not reply directly to this email.
              <br>Email sent on ${formatDate(today)} at ${today.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        </div>
      `;

      const emailText = `
Documents Required - ${subcontractor.name}

Dear ${subcontractor.contactPerson || 'Sir/Madam'},

I hope you're keeping well! We'd love to have you on board and continue working together — we just need a little help keeping our records up to date. It looks like some of your documentation needs to be renewed, and we'd be grateful if you could assist us with this.

${insuranceIssues.length > 0 ? `
Insurance Items Needing Attention:
${insuranceIssues.join('\n')}
` : ''}

${certificationIssues.length > 0 ? `
Certification Items Needing Attention:
${certificationIssues.join('\n')}
` : ''}

What We'd Love From You:
Could you please send us updated documentation for the items above? Here's what we'll need:
${insuranceIssues.length > 0 ? '- Updated insurance certificates showing current coverage\n' : ''}${certificationIssues.length > 0 ? '- Updated certifications with current validity\n' : ''}- Policy numbers and coverage amounts (for insurance)
- Certification IDs and validity periods (for certifications)
- New expiry dates
- Confirmation that coverage meets our minimum requirements

Minimum Coverage Requirements:
- Public Liability Insurance: Minimum £10,000,000
- Employer Liability Insurance: Minimum £10,000,000

${hasExpiredInsurance ?
  'Please Note: We may need to pause work until valid insurance documentation has been received — we appreciate your understanding and prompt attention.' :
  'Friendly Reminder: To avoid any interruption to your work, it would be wonderful if you could send the updated documents before the expiry dates shown above.'
}

How to Send Your Documents:
Could you please send your documents directly to our compliance team at: ${complianceEmail}

If you have any questions at all or need anything clarified, please don't hesitate to get in touch — we're always happy to help.

Thank you so much for your time and for your continued partnership with ${brandName}. We really do appreciate it!

Warm regards,
Compliance Team
${brandName}
Email: ${complianceEmail}

Email sent on ${formatDate(today)} at ${today.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
      `;

      // Send the email with logging information
      // Send insurance reminder email immediately
      const { emailQueueService } = await import('./emailQueue');
      // Build CC list: always include compliance team, plus the logged-in user if available
      const ccAddresses = [complianceEmail];
      if (req.user.email && req.user.email !== complianceEmail) {
        ccAddresses.push(req.user.email);
      }
      const emailResult = await emailQueueService.sendEmailImmediately({
        to: subcontractor.email,
        cc: ccAddresses.join(', '),
        subject: subject,
        text: emailText,
        html: emailHtml,
        emailType: 'subcontractor_insurance_reminder',
        entityId: subcontractorId,
        createdBy: req.user.id
      });

      if (emailResult.success) {
        console.log(`Insurance reminder email sent immediately - Message ID: ${emailResult.messageId}`);
        res.json({ 
          message: "Documentation reminder email sent successfully",
          emailSent: true,
          recipient: subcontractor.email,
          insuranceIssuesFound: insuranceIssues.length,
          certificationIssuesFound: certificationIssues.length,
          urgencyLevel,
          messageId: emailResult.messageId
        });
      } else {
        console.error("Failed to send insurance reminder email:", emailResult.error);
        res.status(500).json({ message: "Failed to send email", error: emailResult.error });
      }
      
    } catch (error) {
      console.error("Error sending insurance reminder email:", error);
      res.status(500).json({ message: "Failed to send insurance reminder email" });
    }
  });

  // Requisition routes
  app.get('/api/requisitions', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), createCacheMiddleware({
    maxAge: 60,
    // Role-scoped responses — key must include user id + role so non-admin users
    // don't share cache entries with each other or with admins.
    key: (req: any) => `requisitions:${req.user?.id}:${req.user?.role}:${req.originalUrl}`,
  }), async (req: any, res) => {
    try {
      // Extract pagination and filter parameters
      const page = req.query.page ? parseInt(req.query.page as string) : 1;
      const pageSize = req.query.pageSize ? parseInt(req.query.pageSize as string) : 50;
      const status = req.query.status as string | undefined;
      const projectId = req.query.projectId ? parseInt(req.query.projectId as string) : undefined;
      const search = req.query.search as string | undefined;

      // Determine userId filter based on role
      let userId: string | undefined;
      if (!(await can(req.user, 'requisitions.view_all'))) {
        // Regular users only see their own requisitions
        userId = req.user.id;
      }

      // Get paginated requisitions with counts
      const result = await storage.getRequisitionsPaginated({
        page,
        pageSize,
        status,
        projectId,
        search,
        userId
      });
      
      res.json(result);
    } catch (error) {
      console.error("Error fetching requisitions:", error);
      res.status(500).json({ message: "Failed to fetch requisitions" });
    }
  });
  
  // Get requisition by ID with all related data
  app.get('/api/requisitions/:id', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      // Get the requisition
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      
      // Check user permission (admin/finance/operations/contracts_manager/financial_controller/project_manager see all, others only see their own)
      if (!(await can(req.user, 'requisitions.view_all')) && requisition.requestedById !== req.user.id) {
        return res.status(403).json({ message: "You don't have permission to view this requisition" });
      }

      // Get related data
      const project = await storage.getProject(requisition.projectId);
      const supplier = await storage.getSupplier(requisition.supplierId!);
      const requestedBy = await storage.getUser(requisition.requestedById!);
      const items = await storage.getRequisitionItems(requisition.id);
      
      // Remove sensitive info from user
      const { password, ...userWithoutPassword } = requestedBy || {};
      
      // Construct the complete requisition object with all related data
      const requisitionWithDetails = {
        ...requisition,
        project,
        supplier,
        user: userWithoutPassword,
        items
      };
      
      res.json(requisitionWithDetails);
    } catch (error) {
      console.error("Error fetching requisition details:", error);
      res.status(500).json({ message: "Failed to fetch requisition details" });
    }
  });
  
  // PDF Generation endpoint
  app.get('/api/requisitions/:id/pdf', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      // Get all required data
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      
      const project = await storage.getProject(requisition.projectId);
      const supplier = await storage.getSupplier(requisition.supplierId!);
      const user = await storage.getUser(requisition.requestedById!);
      const items = await storage.getRequisitionItems(requisition.id);
      
      if (!project || !supplier || !user || !items.length) {
        return res.status(400).json({ 
          message: "Missing required data to generate PDF",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasUser: !!user,
            itemCount: items.length
          }
        });
      }
      
      // Generate the PDF
      const pdfBuffer = await generatePDF('requisition', {
        requisition,
        deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
        items,
        project,
        supplier,
        user
      });
      
      // Set the response headers for PDF download
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="requisition-${requisition.requisitionNumber}.pdf"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      
      // Send the PDF
      res.send(pdfBuffer);
      
    } catch (error) {
      console.error("Error generating PDF:", error);
      res.status(500).json({ message: "Failed to generate PDF", error: String(error) });
    }
  });

  // Email a requisition to finance
  app.post('/api/requisitions/:id/email', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      // Get all required data
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      
      const project = await storage.getProject(requisition.projectId);
      const supplier = await storage.getSupplier(requisition.supplierId!);
      const user = await storage.getUser(requisition.requestedById!);
      const items = await storage.getRequisitionItems(requisition.id);
      
      if (!project || !supplier || !user) {
        console.error(`Missing data for requisition ${id}:`, {
          requisition: {
            id: requisition.id,
            projectId: requisition.projectId,
            supplierId: requisition.supplierId,
            requestedById: requisition.requestedById
          },
          hasProject: !!project,
          hasSupplier: !!supplier,
          hasUser: !!user,
          itemCount: items?.length || 0
        });
        
        return res.status(400).json({ 
          message: "Missing required data to email requisition",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasUser: !!user,
            itemCount: items?.length || 0,
            projectId: requisition.projectId,
            supplierId: requisition.supplierId,
            requestedById: requisition.requestedById
          }
        });
      }

      // Handle case where items might be empty (allow emails for requisitions without items)
      if (!items || items.length === 0) {
        console.log(`Warning: Requisition ${requisition.requisitionNumber} has no items, but proceeding with email`);
      }
      
      // Generate PDF
      const pdfBuffer = await generatePDF('requisition', {
        requisition,
        deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
        items,
        project,
        supplier,
        user
      });
      
      // Send email to procurement and CC requester
      const procurementEmail = await companyProcurementEmail();
      const requesterEmail = user.email;
      
      console.log(`BACKGROUND QUEUE: Requisition email to: ${procurementEmail}, CC: ${requesterEmail}`);
      
      // Queue email for background processing - frontend responds immediately
      const { emailQueueService } = await import('./emailQueue');
      const queueId = await emailQueueService.queueEmail({
        to: procurementEmail,
        cc: requesterEmail,
        subject: `New Purchase Requisition: ${requisition.requisitionNumber}`,
        text: `A new purchase requisition (${requisition.requisitionNumber}) has been submitted by ${user.firstName || ''} ${user.lastName || ''} for project ${project.name}. Please review for procurement processing.`,
        html: `
          <h1>New Purchase Requisition</h1>
          <p>A new purchase requisition has been submitted with the following details:</p>
          <ul>
            <li><strong>Requisition Number:</strong> ${requisition.requisitionNumber}</li>
            <li><strong>Project:</strong> ${project.name} (${project.contractNumber || 'No contract number'})</li>
            <li><strong>Supplier:</strong> ${supplier.name}</li>
            <li><strong>Requested By:</strong> ${user.firstName || ''} ${user.lastName || ''} (${user.email})</li>
            <li><strong>Amount:</strong> £${requisition.totalAmount}</li>
          </ul>
          <p>Please download the attached PDF for complete requisition details: <strong>${requisition.requisitionNumber}.pdf</strong></p>
          <p>Please review this requisition for procurement processing.</p>
          <p>For any questions, please contact ${htmlEscape(await companyName())}.</p>
        `,
        attachments: [
          {
            filename: `${requisition.requisitionNumber}.pdf`,
            content: pdfBuffer
          }
        ],
        emailType: 'requisition',
        entityId: requisition.id,
        createdBy: req.user.id
      });
      
      console.log(`BACKGROUND QUEUE SUCCESS - Queue ID: ${queueId}`);
      res.json({ 
        success: true, 
        message: "Requisition email queued successfully and will be sent in the background",
        recipients: [procurementEmail, requesterEmail].filter(Boolean),
        queueId: queueId
      });
    } catch (error) {
      console.error("Error sending requisition email:", error);
      res.status(500).json({ success: false, message: "Failed to send email", error: String(error) });
    }
  });

  // Fresh endpoint to bypass caching issues
  app.get('/api/requisitions/:id/fresh', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      console.log(`*** FRESH ENDPOINT: Fetching requisition ${id} with depot information`);
      
      // Get the requisition
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      
      // Fetch related data including depot
      const items = await storage.getRequisitionItems(requisition.id);
      const project = requisition.projectId ? await storage.getProject(requisition.projectId) : null;
      const supplier = requisition.supplierId ? await storage.getSupplier(requisition.supplierId!) : null;
      const user = requisition.requestedById ? await storage.getUser(requisition.requestedById!) : null;
      
      // Fetch depot information
      let depot = null;
      if (requisition.supplierDepotId) {
        console.log(`*** FRESH ENDPOINT: Fetching depot ${requisition.supplierDepotId}`);
        depot = await storage.getSupplierDepot(requisition.supplierDepotId);
        console.log(`*** FRESH ENDPOINT: Depot result:`, depot ? depot.name : 'null');
      }
      
      // Remove sensitive info from user data
      let userData = null;
      if (user) {
        const { password, ...userWithoutPassword } = user;
        userData = userWithoutPassword;
      }
      
      const responseData = {
        ...requisition,
        items: items || [],
        project: project || {},
        supplier: supplier || {},
        depot: depot || null,
        user: userData,
        _fresh: true // Marker to confirm fresh endpoint was used
      };
      
      console.log(`*** FRESH ENDPOINT: Response includes depot:`, !!responseData.depot);
      res.json(responseData);
    } catch (error) {
      console.error("Fresh endpoint error:", error);
      res.status(500).json({ message: "Failed to fetch requisition" });
    }
  });

  app.get('/api/requisitions/:id', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      // Disable ALL caching to force fresh requests
      res.set({
        'Cache-Control': 'no-cache, no-store, must-revalidate, private, max-age=0',
        'Pragma': 'no-cache',
        'Expires': '0',
        'Last-Modified': new Date().toUTCString(),
        'ETag': `req-${id}-${Date.now()}`
      });
      
      console.log(`*** FRESH REQUEST: Fetching requisition details for ID: ${id}`);
      
      // Get the requisition
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      
      // Check user permission (admin/finance/operations/contracts_manager/financial_controller/project_manager see all, others only see their own)
      if (!(await can(req.user, 'requisitions.view_all')) && requisition.requestedById !== req.user.id) {
        return res.status(403).json({ message: "You don't have permission to view this requisition" });
      }

      // Fetch related data
      console.log(`Fetching related data for requisition ${requisition.requisitionNumber}`);
      console.log(`Requisition has supplierDepotId: ${requisition.supplierDepotId}`);
      const items = await storage.getRequisitionItems(requisition.id);
      const project = requisition.projectId ? await storage.getProject(requisition.projectId) : null;
      const supplier = requisition.supplierId ? await storage.getSupplier(requisition.supplierId!) : null;
      const user = requisition.requestedById ? await storage.getUser(requisition.requestedById!) : null;
      
      // Fetch depot information if depot is selected - ENHANCED VERSION WITH LOGGING
      let depot = null;
      console.log(`*** MAIN ENDPOINT: Processing requisition ${requisition.requisitionNumber} (ID: ${requisition.id})`);
      console.log(`*** MAIN ENDPOINT: supplierDepotId = ${requisition.supplierDepotId}`);
      
      if (requisition.supplierDepotId) {
        console.log(`*** MAIN ENDPOINT: Attempting to fetch depot with ID: ${requisition.supplierDepotId}`);
        try {
          depot = await storage.getSupplierDepot(requisition.supplierDepotId);
          if (depot) {
            console.log(`*** MAIN ENDPOINT: SUCCESS - Fetched depot: ${depot.name} (${depot.email})`);
            console.log(`*** MAIN ENDPOINT: Full depot object:`, JSON.stringify(depot, null, 2));
          } else {
            console.log(`*** MAIN ENDPOINT: WARNING - No depot found for ID ${requisition.supplierDepotId}`);

          }
        } catch (error) {
          console.error(`*** MAIN ENDPOINT: ERROR - Failed to fetch depot ${requisition.supplierDepotId}:`, error);
        }
      } else {
        console.log(`*** MAIN ENDPOINT: No depot ID found for requisition ${requisition.requisitionNumber}`);
      }
      
      // Remove sensitive info from user data
      let userData = null;
      if (user) {
        const { password, ...userWithoutPassword } = user;
        userData = userWithoutPassword;
      }
      
      // Construct response object with guaranteed depot inclusion
      const responseData = {
        ...requisition,
        items: items || [],
        project: project || {},
        supplier: supplier || {},
        depot: depot || null,
        user: userData,
        _debugInfo: {
          supplierDepotId: requisition.supplierDepotId,
          depotFetched: !!depot,
          timestamp: Date.now()
        }
      };
      
      console.log(`*** MAIN ENDPOINT: Final response for ${requisition.requisitionNumber}`);
      console.log(`*** MAIN ENDPOINT: Depot included:`, !!responseData.depot);
      if (responseData.depot) {
        console.log(`*** MAIN ENDPOINT: Depot details: ${responseData.depot.name} (${responseData.depot.email})`);
      } else if (requisition.supplierDepotId) {
        console.log(`*** MAIN ENDPOINT: ERROR - Missing depot despite supplierDepotId: ${requisition.supplierDepotId}`);
      }
      
      // Add timestamp to force cache refresh for debugging
      (responseData as any).debugTimestamp = Date.now();
      (responseData as any).cacheBypass = Math.random();
      
      res.json(responseData);
    } catch (error) {
      console.error("Error fetching requisition:", error);
      res.status(500).json({ message: "Failed to fetch requisition" });
    }
  });

  // Debug endpoint to test depot fetching and requisition data
  app.get('/api/debug/requisition-depot/:reqId', isAuthenticated, requirePermission('system.maintenance'), async (req: any, res) => {
    try {
      const reqId = parseInt(req.params.reqId);
      if (isNaN(reqId)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      // Fetch requisition
      const requisition = await storage.getRequisition(reqId);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      
      // Fetch depot if available
      let depot = null;
      if (requisition.supplierDepotId) {
        depot = await storage.getSupplierDepot(requisition.supplierDepotId);
      }
      
      res.json({
        requisitionId: reqId,
        supplierDepotId: requisition.supplierDepotId,
        depot: depot,
        success: true 
      });
    } catch (error) {
      console.error("Debug error:", error);
      res.status(500).json({ message: "Debug failed", error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Get requisition items separately (for compatibility with RequisitionViewEdit component)
  app.get('/api/requisitions/:id/items', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }

      // Get the requisition first to check permissions
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }

      // Check user permission (admin/finance/operations/contracts_manager/financial_controller/project_manager see all, others only see their own)
      if (!(await can(req.user, 'requisitions.view_all')) && requisition.requestedById !== req.user.id) {
        return res.status(403).json({ message: "You don't have permission to view this requisition" });
      }

      // Get requisition items
      const items = await storage.getRequisitionItems(id);
      res.json(items);
    } catch (error) {
      console.error("Error fetching requisition items:", error);
      res.status(500).json({ message: "Failed to fetch requisition items" });
    }
  });

  app.post('/api/requisitions', isAuthenticated, requirePermission('requisitions.create'), async (req: any, res) => {
    try {
      // Get user ID properly (session-based auth doesn't have claims.sub)
      const userId = req.user.id;
      
      // Extract email flag from request
      const { emailToFinance, ...requestBody } = req.body;
      
      // Validate requisition data
      const requisitionSchema = insertRequisitionSchema.extend({
        items: z.array(insertRequisitionItemSchema)
      });
      
      const { items, ...requisitionData } = requisitionSchema.parse({
        ...requestBody,
        requestedById: userId
      });

      // Block requisition creation against a completed project
      const targetProject = await storage.getProject(requisitionData.projectId);
      if (!targetProject) {
        return res.status(404).json({ message: "Project not found" });
      }
      if (isProjectClosedForOrdering(targetProject.status)) {
        return res.status(400).json({
          message: `Cannot raise a requisition: project "${targetProject.name}" is completed.`
        });
      }

      // Block requisition creation if subcontractor has expired compliance items
      if (requisitionData.subcontractorId) {
        const compliance = await storage.getSubcontractorComplianceStatus(requisitionData.subcontractorId);
        if (!compliance.compliant) {
          return res.status(400).json({
            message: "Cannot create requisition: subcontractor has expired compliance items",
            issues: compliance.issues
          });
        }
      }

      // Create the requisition
      const requisition = await storage.createRequisition(requisitionData, items);
      
      // Log the requisition creation to system logs
      try {
        const project = await storage.getProject(requisition.projectId);
        const supplier = requisition.supplierId ? await storage.getSupplier(requisition.supplierId!) : null;
        const subcontractor = requisition.subcontractorId ? await storage.getSubcontractor(requisition.subcontractorId) : null;
        await storage.createSystemLog({
          userId: userId,
          userName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
          userEmail: req.user.email,
          action: 'requisition_created',
          entityType: 'requisition',
          entityId: requisition.id,
          entityNumber: requisition.requisitionNumber,
          details: {
            projectName: project?.name,
            supplierName: supplier?.name || subcontractor?.name,
            totalAmount: requisition.totalAmount,
            itemCount: items.length
          },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined
        });
      } catch (logError) {
        console.error("Error logging requisition creation:", logError);
      }
      
      // Note: Removed automatic change tracking for business operations
      
      // Always send email notification to contracts managers when a new requisition is created
      try {
        // Get required data for email
        const project = await storage.getProject(requisition.projectId);
        const supplier = await storage.getSupplier(requisition.supplierId!);
        const requester = await storage.getUser(userId);
        const items = await storage.getRequisitionItems(requisition.id);
        
        if (project && supplier && requester && items.length > 0) {
          // Import required functions
          const { emailQueueService } = await import('./emailQueue');
          const { generatePDF } = await import('./pdf');
          
          // Generate PDF for attachment
          const pdfBuffer = await generatePDF('requisition', {
            requisition,
            deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
            items,
            project,
            supplier,
            user: requester
          });
          
          // Get all contracts manager users
          const users = await storage.getCompanyUsers();
          const contractsManagers = users.filter(user => user.role === 'contracts_manager');
          
          // If no contracts managers exist, fallback to finance/admin users
          const targetUsers = contractsManagers.length > 0 ? contractsManagers : users.filter(user => user.role === 'finance' || user.role === 'admin');
          
          if (targetUsers.length > 0) {
            // Get requester name for notification
            const requesterName = `${requester.firstName || ''} ${requester.lastName || ''}`.trim() || requester.email;
            
            // Send notifications and emails to contracts managers via NotificationService
            await notificationService.notifyRequisitionApproval(
              requisition.id,
              requisition.requisitionNumber,
              requesterName,
              parseFloat(requisition.totalAmount).toFixed(2)
            );
            console.log(`Contracts manager notification sent for ${requisition.requisitionNumber}`);
          } else {
            console.warn('No contracts managers or finance/admin users found to notify');
          }
        }
      } catch (emailError) {
        console.error('Error sending contracts manager notification email:', emailError);
        // Don't fail the requisition creation if email fails
      }
      
      // If email flag is set, also send email to procurement and CC the creator (legacy behavior)
      if (emailToFinance) {
        try {
          // Get required data for email
          const project = await storage.getProject(requisition.projectId);
          const supplier = await storage.getSupplier(requisition.supplierId!);
          const requester = await storage.getUser(userId);
          const items = await storage.getRequisitionItems(requisition.id);
          
          if (project && supplier && requester && items.length > 0) {
            // Import required functions
            const { emailQueueService } = await import('./emailQueue');
            const { generatePDF } = await import('./pdf');
            
            // Generate PDF for attachment
            const pdfBuffer = await generatePDF('requisition', {
              requisition,
              deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
              items,
              project,
              supplier,
              user: requester
            });
            
            // Send email to procurement and CC requester immediately
            const procurementEmail = await companyProcurementEmail();
            const requesterEmail = requester.email;

            console.log(`Sending requisition creation email immediately to: ${procurementEmail}, CC: ${requesterEmail}`);
            
            const emailResult = await emailQueueService.sendEmailImmediately({
              to: procurementEmail,
              cc: requesterEmail,
              subject: `New Purchase Requisition: ${requisition.requisitionNumber}`,
              text: `A new purchase requisition (${requisition.requisitionNumber}) has been submitted by ${requester.firstName || ''} ${requester.lastName || ''} for project ${project.name}. Please review for procurement processing.`,
              html: `
                <h1>New Purchase Requisition</h1>
                <p>A new purchase requisition has been submitted with the following details:</p>
                <ul>
                  <li><strong>Requisition Number:</strong> ${requisition.requisitionNumber}</li>
                  <li><strong>Project:</strong> ${project.name} (${project.contractNumber || 'No contract number'})</li>
                  <li><strong>Supplier:</strong> ${supplier.name}</li>
                  <li><strong>Requested By:</strong> ${requester.firstName || ''} ${requester.lastName || ''} (${requester.email})</li>
                  <li><strong>Amount:</strong> £${requisition.totalAmount}</li>
                  <li><strong>Delivery Date:</strong> ${requisition.deliveryDate}</li>
                </ul>
                <p>Please review this requisition for procurement processing.</p>
                <p>For any questions, please contact ${htmlEscape(await companyName())}.</p>
              `,
              attachments: [
                {
                  filename: `${requisition.requisitionNumber}.pdf`,
                  content: pdfBuffer
                }
              ],
              emailType: 'requisition_creation',
              entityId: requisition.id,
              createdBy: userId
            });

            if (emailResult.success) {
              console.log(`Requisition creation email sent immediately - Message ID: ${emailResult.messageId}`);
            } else {
              console.error('Failed to send requisition creation email:', emailResult.error);
            }
          }
        } catch (emailError) {
          console.error('Error sending requisition email:', emailError);
          // Don't fail the requisition creation if email fails
        }
      }
      
      // Invalidate caches and return response
      invalidateCache('/api/requisitions');
      invalidateCache('/api/dashboard');
      res.status(201).json(requisition);
    } catch (error) {
      if (error instanceof ZodError) {
        console.error("Validation error creating requisition:", fromZodError(error).message);
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating requisition:", error);
      console.error("Error stack:", error instanceof Error ? error.stack : 'No stack trace available');
      console.error("Request body:", JSON.stringify(req.body, null, 2));
      res.status(500).json({ 
        message: "Failed to create requisition", 
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Update requisition (full update for finance/admin)
  app.put('/api/requisitions/:id', isAuthenticated, async (req: any, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }

      // Check if user has permission to edit requisitions (operations has view-only access)
      if (!(await can(req.user, 'requisitions.edit'))) {
        return res.status(403).json({ message: "Insufficient permissions to edit requisitions" });
      }

      // Validate requisition data
      const requisitionSchema = insertRequisitionSchema.extend({
        items: z.array(insertRequisitionItemSchema)
      });

      const { items, ...requisitionData } = requisitionSchema.parse(req.body);

      // Check if requisition exists
      const existingRequisition = await storage.getRequisition(id);
      if (!existingRequisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }

      // Update the requisition
      const updatedRequisition = await storage.updateRequisition(id, requisitionData);
      if (!updatedRequisition) {
        return res.status(404).json({ message: "Failed to update requisition" });
      }
      
      // Track the change
      // Note: Removed automatic change tracking for business operations

      // Save existing items before deleting (for rollback if insert fails)
      const existingItems = await storage.getRequisitionItems(id);
      await storage.deleteRequisitionItems(id);
      if (items.length > 0) {
        try {
          await storage.createRequisitionItems(id, items);
        } catch (itemError) {
          // Restore original items to prevent data loss
          if (existingItems.length > 0) {
            await storage.createRequisitionItems(id, existingItems.map(i => ({
              description: i.description,
              quantity: Number(i.quantity),
              unit: i.unit,
              unitPrice: Number(i.unitPrice),
              totalPrice: Number(i.totalPrice),
            })));
          }
          throw itemError;
        }
      }

      // Invalidate caches and return updated requisition
      invalidateCache('/api/requisitions');
      invalidateCache('/api/dashboard');
      res.json(updatedRequisition);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating requisition:", error);
      res.status(500).json({ message: "Failed to update requisition" });
    }
  });

  app.patch('/api/requisitions/:id/works-type', isAuthenticated, async (req: any, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      if (!(await can(req.user, 'requisitions.tag_works_type'))) {
        return res.status(403).json({ message: "Insufficient permissions" });
      }
      const { worksType } = req.body;
      if (worksType !== null && worksType !== 'normal_works' && worksType !== 'ce') {
        return res.status(400).json({ message: "Invalid worksType value" });
      }
      const updated = await storage.updateRequisition(id, { worksType });
      if (!updated) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      invalidateCache('/api/requisitions');
      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/dashboard');
      res.json(updated);
    } catch (error) {
      console.error("Error updating works type:", error);
      res.status(500).json({ message: "Failed to update works type" });
    }
  });

  app.put('/api/requisitions/:id/status', isAuthenticated, async (req: any, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      const { status, poNumber, rejectionReason, financialControllerNote } = req.body;
      if (!status || !['pending', 'contracts_approved', 'financial_controller_approved', 'approved', 'rejected', 'cancelled'].includes(status)) {
        return res.status(400).json({ message: "Invalid status value" });
      }

      // PO numbers are now auto-generated when the Pending PO is created at Financial
      // Controller approval, so the final-approval transition no longer requires one.

      // Financial Controller approval requires an allocation note for the finance team
      if (status === 'financial_controller_approved' && !financialControllerNote?.trim()) {
        return res.status(400).json({ message: "A note for the finance team is required" });
      }

      // If rejecting, require a reason
      if (status === 'rejected' && !rejectionReason) {
        return res.status(400).json({ message: "Rejection reason is required" });
      }
      
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      
      // Check permissions based on current workflow state and user role
      const isRequester = requisition.requestedById === req.user.id;
      // Each workflow step is its own permission (Administrator always holds all of them).
      const [isContractsManager, isFinancialController, isFinanceOrAdmin] = await Promise.all([
        can(req.user, 'requisitions.approve_contracts'),
        can(req.user, 'requisitions.approve_financial'),
        can(req.user, 'requisitions.raise_po'),
      ]);

      // New workflow validation:
      // - Pending: Can be approved by contracts manager OR admin (goes to contracts_approved)
      // - Contracts_approved: Can be approved by financial controller, with a note (goes to financial_controller_approved)
      // - Financial_controller_approved: Can be approved by finance/admin (goes to approved)
      // - Any status: Can be rejected by contracts manager, financial controller, finance, or admin
      // - Only requester can cancel

      let hasPermission = false;

      if (status === 'contracts_approved' && isContractsManager && requisition.status?.toLowerCase() === 'pending') {
        hasPermission = true; // Contracts manager or admin approving pending requisition
      } else if (status === 'financial_controller_approved' && isFinancialController && requisition.status?.toLowerCase() === 'contracts_approved') {
        hasPermission = true; // Financial controller approving contracts-approved requisition
      } else if (status === 'approved' && isFinanceOrAdmin && requisition.status?.toLowerCase() === 'financial_controller_approved') {
        hasPermission = true; // Finance or admin approving financial-controller-approved requisition
      } else if (status === 'rejected' && (isContractsManager || isFinancialController || isFinanceOrAdmin)) {
        hasPermission = true; // Contracts manager, financial controller, finance, or admin can reject
      } else if (status === 'cancelled' && isRequester) {
        hasPermission = true; // Requester can cancel their own requisition
      }
      
      if (!hasPermission) {
        return res.status(403).json({ message: "You don't have permission to update this requisition to that status" });
      }
      
      // Update requisition status and related fields
      const updateData: any = { status };
      if (status === 'rejected' && rejectionReason) {
        updateData.rejectionReason = rejectionReason;
      }
      
      // Track contracts manager approval
      if (status === 'contracts_approved' && isContractsManager) {
        updateData.contractsApprovedById = req.user.id;
        updateData.contractsApprovedAt = new Date();
        // Store contracts manager name for historical purposes
        const approver = await storage.getUser(req.user.id);
        if (approver) {
          const approverName = `${approver.firstName || ''} ${approver.lastName || ''}`.trim() || approver.email;
          updateData.contractsApprovedByName = approverName;
        }
      }

      // Track financial controller approval (and capture the allocation note for finance)
      if (status === 'financial_controller_approved' && isFinancialController) {
        updateData.financialControllerApprovedById = req.user.id;
        updateData.financialControllerApprovedAt = new Date();
        updateData.financialControllerNote = financialControllerNote.trim();
        const fcApprover = await storage.getUser(req.user.id);
        if (fcApprover) {
          const fcApproverName = `${fcApprover.firstName || ''} ${fcApprover.lastName || ''}`.trim() || fcApprover.email;
          updateData.financialControllerApprovedByName = fcApproverName;
        }
      }
      
      const updatedRequisition = await storage.updateRequisition(id, updateData);

      // FC approval no longer auto-creates a Purchase Order. The FC allocation note is
      // persisted on the requisition (above); Finance later creates the PO MANUALLY via the
      // "Create Purchase Order" form, entering the real PO number themselves, then chooses
      // "Submit PO" or "Submit & send to supplier".

      // Rollback: if a requisition is rejected/cancelled while it still has a Pending PO,
      // cancel that PO so no orphan remains in the Finance queue.
      if (status === 'rejected' || status === 'cancelled') {
        try {
          const existingPO = await storage.getPurchaseOrderByRequisition(id);
          if (existingPO && existingPO.status === 'pending') {
            await storage.updatePurchaseOrder(existingPO.id, { status: 'cancelled' });
            try {
              const project = await storage.getProject(requisition.projectId);
              await storage.createSystemLog({
                userId: req.user.id,
                userName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
                userEmail: req.user.email,
                action: 'purchase_order_cancelled',
                entityType: 'purchase_order',
                entityId: existingPO.id,
                entityNumber: existingPO.poNumber,
                details: {
                  requisitionNumber: requisition.requisitionNumber,
                  projectName: project?.name,
                  reason: status === 'rejected' ? (rejectionReason || 'Requisition rejected') : 'Requisition cancelled',
                  requisitionStatus: status
                },
                ipAddress: req.ip || 'unknown',
                userAgent: req.headers['user-agent'] || undefined
              });
            } catch (logError) {
              console.error("Error logging PO cancellation:", logError);
            }
            invalidateCache('/api/purchase-orders');
          }
        } catch (cancelError) {
          console.error('Failed to cancel Pending PO on rollback:', cancelError);
        }
      }

      // Log the status change to system logs
      try {
        const project = await storage.getProject(requisition.projectId);
        const supplier = await storage.getSupplier(requisition.supplierId!);
        let action = 'requisition_status_changed';
        if (status === 'contracts_approved') action = 'requisition_contracts_approved';
        else if (status === 'financial_controller_approved') action = 'requisition_financial_controller_approved';
        else if (status === 'approved') action = 'requisition_approved';
        else if (status === 'rejected') action = 'requisition_rejected';
        else if (status === 'cancelled') action = 'requisition_cancelled';
        
        await storage.createSystemLog({
          userId: req.user.id,
          userName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
          userEmail: req.user.email,
          action,
          entityType: 'requisition',
          entityId: requisition.id,
          entityNumber: requisition.requisitionNumber,
          details: {
            previousStatus: requisition.status,
            newStatus: status,
            projectName: project?.name,
            supplierName: supplier?.name,
            totalAmount: requisition.totalAmount,
            poNumber: poNumber || undefined,
            rejectionReason: rejectionReason || undefined,
            financialControllerNote: status === 'financial_controller_approved' ? financialControllerNote?.trim() : undefined
          },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined
        });
      } catch (logError) {
        console.error("Error logging requisition status change:", logError);
      }
      
      // Final approval no longer creates a PO — the Pending PO already exists from FC
      // approval, and Finance completes the requisition via the issue endpoint. This
      // legacy branch is retained only for its requester notification email.
      if (status === 'approved') {
        const userId = req.user.id;
        const user = await storage.getUser(userId);

        // The Pending PO was created at FC approval; reuse it for the notification.
        const purchaseOrder: any = await storage.getPurchaseOrderByRequisition(id);

        // Send approval notification — all prep + send steps are best-effort
        try {
          const project = await storage.getProject(requisition.projectId);
          const supplier = await storage.getSupplier(requisition.supplierId!);
          const requester = await storage.getUser(requisition.requestedById!);

          if (requisition.supplierDepotId) {
            await storage.getSupplierDepot(requisition.supplierDepotId);
          }

          if (project && supplier && requester && user && purchaseOrder) {
            console.log(`Purchase order ${purchaseOrder.poNumber} created - email sending will be handled by explicit user action`);

            const { emailQueueService } = await import('./emailQueue');
            const requesterEmailQueueId = await emailQueueService.queueEmail({
              to: requester.email || 'requester@example.com',
              subject: `Your Requisition ${requisition.requisitionNumber} has been approved`,
              text: `Your purchase requisition (${requisition.requisitionNumber}) has been approved and Purchase Order ${purchaseOrder.poNumber} has been issued.`,
              html: `
                <h1>Requisition Approved</h1>
                <p>Dear ${requester.firstName || 'User'},</p>
                <p>We are pleased to inform you that your purchase requisition has been approved:</p>
                <ul>
                  <li><strong>Requisition Number:</strong> ${requisition.requisitionNumber}</li>
                  <li><strong>Purchase Order Number:</strong> ${purchaseOrder.poNumber}</li>
                  <li><strong>Project:</strong> ${project.name}</li>
                  <li><strong>Supplier:</strong> ${supplier.name}</li>
                  <li><strong>Total Amount:</strong> £${purchaseOrder.totalAmount}</li>
                </ul>
                <p>A purchase order has been generated. The purchase order will be sent to the supplier when you choose to email it.</p>
                <p>Regards,<br>${htmlEscape(await companyName())}</p>
              `,
              emailType: 'requisition_approval',
              entityId: requisition.id,
              createdBy: req.user.id
            });

            console.log(`Approval email to requester queued (ID: ${requesterEmailQueueId})`);
          }
        } catch (emailError) {
          console.error('Non-fatal: approval notification email failed:', emailError);
        }

        invalidateCache('/api/requisitions');
        invalidateCache('/api/dashboard');
        invalidateCache('/api/purchase-orders');
        return res.json({
          requisition: updatedRequisition,
          purchaseOrder
        });
      } else if (status === 'contracts_approved') {
        // Contracts manager has approved - notify requester and the financial controller(s)
        const userId = req.user.id;
        try {
          const user = await storage.getUser(userId);
          const requester = await storage.getUser(requisition.requestedById!);

          if (user && requester) {
            // Import notification service
            const { notificationService } = await import('./notificationService');

            // Notify requester that contracts manager approved their requisition
            await notificationService.notifyContractsApprovalConfirmation(
              requisition.id,
              requisition.requisitionNumber,
              requisition.requestedById!,
              user.firstName + ' ' + user.lastName
            );

            // Notify financial controller(s) that the requisition is ready for their review
            await notificationService.notifyContractsManagerApproval(
              requisition.id,
              requisition.requisitionNumber,
              user.firstName + ' ' + user.lastName,
              requisition.totalAmount.toString()
            );

            // Get project and supplier details for email
            const project = await storage.getProject(requisition.projectId);
            const supplier = await storage.getSupplier(requisition.supplierId!);

            if (project && supplier) {
              // Import email service and PDF generator
              const { emailQueueService } = await import('./emailQueue');
              const { generatePDF } = await import('./pdf');

              // Generate PDF for attachment
              const requisitionItems = await storage.getRequisitionItems(requisition.id);
              const pdfBuffer = await generatePDF('requisition', {
                requisition,
                deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
                items: requisitionItems,
                project,
                supplier,
                user: requester
              });

              // Approver display name (falls back to email if no name set)
              const approverName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Approver';

              // Send email notification to procurement about the approval
              const procurementEmail = await companyProcurementEmail();
              const procurementEmailQueueId = await emailQueueService.queueEmail({
                to: procurementEmail,
                cc: requester.email,
                subject: `Requisition ${requisition.requisitionNumber} Approved by ${approverName}`,
                text: `Purchase requisition ${requisition.requisitionNumber} has been approved by ${approverName} and is now ready for Financial Controller review.`,
                html: `
                  <h1>Requisition Approved by ${approverName}</h1>
                  <p>A purchase requisition has been approved and is ready for the next stage of processing:</p>
                  <ul>
                    <li><strong>Requisition Number:</strong> ${requisition.requisitionNumber}</li>
                    <li><strong>Project:</strong> ${project.name} (${project.contractNumber || 'No contract number'})</li>
                    <li><strong>Supplier:</strong> ${supplier.name}</li>
                    <li><strong>Total Amount:</strong> £${requisition.totalAmount}</li>
                    <li><strong>Requested By:</strong> ${requester.firstName || ''} ${requester.lastName || ''} (${requester.email})</li>
                    <li><strong>Approved By:</strong> ${approverName}</li>
                    <li><strong>Status:</strong> Ready for Financial Controller Review</li>
                  </ul>
                  <p><strong>Next Action:</strong> This requisition is now ready for Financial Controller review before it proceeds to the finance team.</p>
                  <p>For any questions, please contact ${htmlEscape(await companyName())}.</p>
                `,
                attachments: [
                  {
                    filename: `${requisition.requisitionNumber}-approved.pdf`,
                    content: pdfBuffer
                  }
                ],
                emailType: 'requisition_approval_notification',
                entityId: requisition.id,
                createdBy: req.user.id
              });

              console.log(`Procurement approval notification queued (ID: ${procurementEmailQueueId})`);

              // Send email notification to requester about contracts approval
              const contractsApprovalEmailQueueId = await emailQueueService.queueEmail({
                to: requester.email || 'requester@example.com',
                subject: `Your Requisition ${requisition.requisitionNumber} approved by ${approverName}`,
                text: `Your purchase requisition (${requisition.requisitionNumber}) has been approved by ${approverName} and is now with the Financial Controller for review.`,
                html: `
                  <h1>Approval Received</h1>
                  <p>Dear ${requester.firstName || 'User'},</p>
                  <p>Good news! Your purchase requisition has been approved by ${approverName} and is progressing through the approval process:</p>
                  <ul>
                    <li><strong>Requisition Number:</strong> ${requisition.requisitionNumber}</li>
                    <li><strong>Total Amount:</strong> £${requisition.totalAmount}</li>
                    <li><strong>Approved by:</strong> ${approverName}</li>
                    <li><strong>Next Step:</strong> Financial Controller Review</li>
                  </ul>
                  <p>Your requisition is now with the Financial Controller for review before it proceeds to the finance team.</p>
                  <p>Regards,<br>${htmlEscape(await companyName())}</p>
                `,
                emailType: 'requisition_contracts_approval',
                entityId: requisition.id,
                createdBy: req.user.id
              });

              console.log(`Contracts approval email to requester queued (ID: ${contractsApprovalEmailQueueId})`);
            }
          }
        } catch (emailError) {
          console.error('Non-fatal: contracts approval notification failed:', emailError);
        }
      } else if (status === 'financial_controller_approved') {
        // Financial controller has approved with an allocation note - notify and email the finance team
        const userId = req.user.id;
        const note = financialControllerNote.trim();
        try {
          const user = await storage.getUser(userId);
          const requester = await storage.getUser(requisition.requestedById!);

          if (user) {
            const { notificationService } = await import('./notificationService');
            const fcName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Financial Controller';

            // In-app notify finance/admin that the requisition is ready for final approval + PO, including the note
            await notificationService.notifyFinancialControllerApproval(
              requisition.id,
              requisition.requisitionNumber,
              fcName,
              requisition.totalAmount.toString(),
              note
            );

            // Confirm to the requester that the requisition is progressing
            if (requester) {
              await notificationService.notifyStatusChange(
                requisition.requestedById!,
                'requisition',
                requisition.id,
                requisition.requisitionNumber,
                'contracts_approved',
                'financial_controller_approved'
              );
            }

            const project = await storage.getProject(requisition.projectId);
            const supplier = await storage.getSupplier(requisition.supplierId!);

            if (project && supplier && requester) {
              const { emailQueueService } = await import('./emailQueue');
              const { generatePDF } = await import('./pdf');

              const requisitionItems = await storage.getRequisitionItems(requisition.id);
              const pdfBuffer = await generatePDF('requisition', {
                requisition,
                deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
                items: requisitionItems,
                project,
                supplier,
                user: requester
              });

              // Build the finance team recipient list (finance + admin users)
              const allUsers = await storage.getCompanyUsers();
              const financeRecipients = allUsers
                .filter(u => (u.role === 'finance' || u.role === 'admin') && u.isActive !== false && u.email)
                .map(u => u.email);
              const toAddress = financeRecipients.length > 0
                ? financeRecipients.join(', ')
                : (await companyProcurementEmail());

              const financeEmailQueueId = await emailQueueService.queueEmail({
                to: toAddress,
                subject: `Requisition ${requisition.requisitionNumber} ready for PO — approved by ${fcName}`,
                text: `Purchase requisition ${requisition.requisitionNumber} has been approved by the Financial Controller (${fcName}) and is ready for final finance approval and purchase order creation.\n\nAllocation note from the Financial Controller:\n${note}`,
                html: `
                  <h1>Requisition Ready for Finance / PO</h1>
                  <p>Purchase requisition <strong>${requisition.requisitionNumber}</strong> has been approved by the Financial Controller and is ready for final finance approval and purchase order creation:</p>
                  <ul>
                    <li><strong>Requisition Number:</strong> ${requisition.requisitionNumber}</li>
                    <li><strong>Project:</strong> ${project.name} (${project.contractNumber || 'No contract number'})</li>
                    <li><strong>Supplier:</strong> ${supplier.name}</li>
                    <li><strong>Total Amount:</strong> £${requisition.totalAmount}</li>
                    <li><strong>Requested By:</strong> ${requester.firstName || ''} ${requester.lastName || ''} (${requester.email})</li>
                    <li><strong>Approved By (Financial Controller):</strong> ${fcName}</li>
                  </ul>
                  <div style="background-color:#eef2ff;border-left:4px solid #6366f1;padding:12px 16px;margin:16px 0;border-radius:6px;">
                    <p style="margin:0 0 4px 0;"><strong>Allocation note for the Finance Team:</strong></p>
                    <p style="margin:0;white-space:pre-wrap;">${note}</p>
                  </div>
                  <p><strong>Next Action:</strong> Finance to give final approval and create the purchase order.</p>
                  <p>For any questions, please contact ${htmlEscape(await companyName())}.</p>
                `,
                attachments: [
                  {
                    filename: `${requisition.requisitionNumber}-fc-approved.pdf`,
                    content: pdfBuffer
                  }
                ],
                emailType: 'requisition_financial_controller_approval',
                entityId: requisition.id,
                createdBy: req.user.id
              });

              console.log(`Finance notification (FC approval) queued (ID: ${financeEmailQueueId})`);
            }
          }
        } catch (emailError) {
          console.error('Non-fatal: financial controller approval notification failed:', emailError);
        }
      } else if (status === 'rejected') {
        // Send email notification about rejection
        // Handle both standard auth and claims-based auth
        const userId = req.user.id || req.user.claims?.sub;
        try {
          const user = await storage.getUser(userId);
          const requester = await storage.getUser(requisition.requestedById!);
          const project = await storage.getProject(requisition.projectId);

          if (requester && project && user) {
            // Import notification service for rejection
            const { notificationService } = await import('./notificationService');

            // Notify about rejection with enhanced info
            await notificationService.notifyRequisitionRejected(
              requisition.id,
              requisition.requisitionNumber,
              requisition.requestedById!,
              rejectionReason,
              user.firstName + ' ' + user.lastName
            );

            // Send rejection email to requester with reason immediately
            const { emailQueueService } = await import('./emailQueue');
            const rejectionEmailQueueId = await emailQueueService.queueEmail({
              to: requester.email || 'requester@example.com',
              subject: `Your Requisition ${requisition.requisitionNumber} has been rejected`,
              text: `Your purchase requisition (${requisition.requisitionNumber}) has been rejected. Reason: ${rejectionReason}`,
              html: `
                <h1>Requisition Rejected</h1>
                <p>Dear ${requester.firstName || 'User'},</p>
                <p>We regret to inform you that your purchase requisition has been rejected:</p>
                <ul>
                  <li><strong>Requisition Number:</strong> ${requisition.requisitionNumber}</li>
                  <li><strong>Project:</strong> ${project.name}</li>
                  <li><strong>Total Amount:</strong> £${requisition.totalAmount}</li>
                  <li><strong>Rejected by:</strong> ${user.firstName} ${user.lastName}</li>
                </ul>
                <p><strong>Reason for rejection:</strong> ${rejectionReason}</p>
                <p>If you need any clarification, please contact the ${isContractsManager ? 'contracts' : 'finance'} department.</p>
                <p>Regards,<br>${htmlEscape(await companyName())}</p>
              `,
              emailType: 'requisition_rejection',
              entityId: requisition.id,
              createdBy: req.user.id
            });

            console.log(`Rejection email to requester queued (ID: ${rejectionEmailQueueId})`);
          }
        } catch (emailError) {
          console.error('Non-fatal: rejection notification email failed:', emailError);
        }
      }
      
      invalidateCache('/api/requisitions');
      invalidateCache('/api/dashboard');
      res.json(updatedRequisition);
    } catch (error) {
      console.error("Error updating requisition status:", error);
      console.error("Error details:", error instanceof Error ? error.message : String(error));
      console.error("Error stack:", error instanceof Error ? error.stack : 'No stack trace');
      
      // Log the specific error to help debug
      await ErrorLogger.logError(
        error instanceof Error ? error : new Error(String(error)),
        req.user?.id,
        req.user?.email,
        req.originalUrl,
        { endpoint: req.path, method: req.method, statusCode: 500 }
      );
      
      res.status(500).json({ message: "Failed to update requisition status" });
    }
  });

  // Purchase Order routes - optimized for performance (no server cache - role-filtered per user)
  app.get('/api/purchase-orders', isAuthenticated, createCacheMiddleware({ maxAge: 60 }), async (req: any, res) => {
    try {
      const enrichedOrders = await storage.getPurchaseOrdersEnriched();
      
      let filteredOrders;
      if (await can(req.user, 'purchase_orders.view')) {
        filteredOrders = enrichedOrders;
      } else {
        filteredOrders = enrichedOrders.filter((order: any) => {
          return order.requisition && order.requisition.requestedById === req.user.id;
        });
      }
      
      res.json(filteredOrders);
    } catch (error) {
      console.error("Error fetching purchase orders:", error);
      res.status(500).json({ message: "Failed to fetch purchase orders" });
    }
  });

  // Get itemized export data for purchase orders - splits each PO into individual item rows
  app.get('/api/purchase-orders/export-items', isAuthenticated, async (req: any, res) => {
    try {
      const enrichedOrders = await storage.getPurchaseOrdersEnriched();
      
      let authorizedOrders;
      if (await can(req.user, 'purchase_orders.export')) {
        authorizedOrders = enrichedOrders;
      } else {
        authorizedOrders = enrichedOrders.filter((order: any) => {
          return order.requisition && order.requisition.requestedById === req.user.id;
        });
      }
      
      const orderIds = req.query.ids ? req.query.ids.split(',').map((id: string) => parseInt(id)) : null;
      const filteredPOs = orderIds 
        ? authorizedOrders.filter((po: any) => orderIds.includes(po.id))
        : authorizedOrders;
      
      const requisitionIds = Array.from(new Set(filteredPOs.map((po: any) => po.requisitionId)));
      const itemsPromises = requisitionIds.map(id => storage.getRequisitionItems(id));
      const allItems = await Promise.all(itemsPromises);
      const itemsMap = new Map(requisitionIds.map((id, idx) => [id, allItems[idx]]));
      
      const exportData: Array<{
        poNumber: string;
        poStatus: string;
        issueDate: string;
        projectName: string;
        supplierName: string;
        requisitionNumber: string;
        itemDescription: string;
        quantity: string;
        unit: string;
        unitPrice: string;
        lineTotal: string;
        poTotal: string;
        approvedBy: string;
      }> = [];
      
      for (const po of filteredPOs) {
        const items = itemsMap.get(po.requisitionId) || [];
        
        for (const item of items) {
          exportData.push({
            poNumber: po.poNumber || '',
            poStatus: po.status || '',
            issueDate: po.issueDate || '',
            projectName: po.project?.name || '',
            supplierName: po.supplier?.name || '',
            requisitionNumber: po.requisition?.requisitionNumber || '',
            itemDescription: item.description || '',
            quantity: String(item.quantity || ''),
            unit: item.unit || '',
            unitPrice: String(item.unitPrice || ''),
            lineTotal: String(item.totalPrice || ''),
            poTotal: String(po.totalAmount || ''),
            approvedBy: po.approvedByName || ''
          });
        }
      }
      
      res.json(exportData);
    } catch (error) {
      console.error("Error fetching itemized purchase order data:", error);
      res.status(500).json({ message: "Failed to fetch itemized purchase order data" });
    }
  });

  // Get email delivery status for purchase orders - MUST be before :id route
  app.get('/api/purchase-orders/email-status', isAuthenticated, createCacheMiddleware({ maxAge: 120 }), async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'purchase_orders.email'))) {
        return res.status(403).json({ message: "Access denied" });
      }

      const emailLogsData = await db.execute(sql`
        SELECT DISTINCT ON (entity_id)
          entity_id,
          status,
          "to",
          sent_at,
          message_id,
          error_message
        FROM email_logs
        WHERE email_type = 'purchase_order' AND entity_id IS NOT NULL AND company_id = ${currentCompanyId()}
        ORDER BY entity_id, sent_at DESC NULLS LAST
      `);

      const deliveryStatus: Record<number, {
        status: 'sent' | 'failed' | 'pending';
        lastSentAt?: Date;
        recipient?: string;
        messageId?: string;
        errorMessage?: string;
      }> = {};

      for (const log of emailLogsData.rows) {
        const row = log as any;
        deliveryStatus[row.entity_id] = {
          status: row.status as 'sent' | 'failed',
          lastSentAt: row.sent_at || undefined,
          recipient: row.to || undefined,
          messageId: row.message_id || undefined,
          errorMessage: row.error_message || undefined
        };
      }

      res.json(deliveryStatus);
    } catch (error) {
      console.error("Error getting purchase order email status:", error);
      res.json({});
    }
  });

  app.get('/api/purchase-orders/:id', isAuthenticated, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }
      
      // Get the purchase order
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      
      // Get the related requisition
      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (!requisition) {
        return res.status(404).json({ message: "Related requisition not found" });
      }
      
      // Check user permission (admin/finance/operations/contracts_manager/project_manager/financial_controller see all, others only see their own)
      if (!(await can(req.user, 'purchase_orders.view'))) {
        return res.status(403).json({ message: "You don't have permission to view this purchase order" });
      }
      
      // Get all related data
      const project = await storage.getProject(requisition.projectId);
      const supplier = await storage.getSupplier(requisition.supplierId!);
      const approver = await storage.getUser(purchaseOrder.approvedById!);
      const requestedBy = await storage.getUser(requisition.requestedById!);
      const items = await storage.getRequisitionItems(requisition.id);
      
      // Get depot information if a depot was selected
      let depot = null;
      if (requisition.supplierDepotId) {
        depot = await storage.getSupplierDepot(requisition.supplierDepotId);
      }
      
      // Remove sensitive info from users
      let approverData = null;
      if (approver) {
        const { password, ...approverWithoutPassword } = approver;
        approverData = approverWithoutPassword;
      }
      
      let requesterData = null;
      if (requestedBy) {
        const { password, ...requesterWithoutPassword } = requestedBy;
        requesterData = requesterWithoutPassword;
      }
      
      // Construct the complete purchase order object with all related data
      const purchaseOrderWithDetails = {
        ...purchaseOrder,
        requisition,
        project,
        supplier,
        depot,
        items,
        user: approverData,
        requestedBy: requesterData
      };
      
      res.json(purchaseOrderWithDetails);
    } catch (error) {
      console.error("Error fetching purchase order details:", error);
      res.status(500).json({ message: "Failed to fetch purchase order details" });
    }
  });
  
  // Generate PDF for purchase order
  app.get('/api/purchase-orders/:id/pdf', isAuthenticated, requireAnyPermission('purchase_orders.view', 'purchase_orders.email'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }
      
      // Get the purchase order
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      
      // Get the related requisition
      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (!requisition) {
        return res.status(404).json({ message: "Related requisition not found" });
      }
      
      // Get all related data including the user who requested it
      const project = await storage.getProject(requisition.projectId);
      const supplier = await storage.getSupplier(requisition.supplierId!);
      const approver = await storage.getUser(purchaseOrder.approvedById!);
      const requester = await storage.getUser(requisition.requestedById!);
      const items = await storage.getRequisitionItems(requisition.id);
      
      // Get depot information if a depot was selected
      let depot = null;
      if (requisition.supplierDepotId) {
        depot = await storage.getSupplierDepot(requisition.supplierDepotId);
      }
      
      if (!project || !supplier || !approver || !requester || !items.length) {
        return res.status(400).json({ 
          message: "Missing required data to generate PDF",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasApprover: !!approver,
            hasRequester: !!requester,
            itemCount: items.length,
            hasDepot: !!depot
          }
        });
      }
      
      // Generate the PDF
      const pdfBuffer = await generatePDF('purchaseOrder', {
        purchaseOrder,
        requisition,
        deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
        items,
        project,
        supplier,
        depot,
        approver,
        user: requester
      });
      
      // Set the response headers for PDF download
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="purchase-order-${purchaseOrder.poNumber}.pdf"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      
      // Send the PDF
      res.send(pdfBuffer);
      
    } catch (error) {
      console.error("Error generating PDF:", error);
      res.status(500).json({ message: "Failed to generate PDF", error: String(error) });
    }
  });

  // Export purchase order to WCS Excel format
  app.get('/api/purchase-orders/:id/wcs-export', isAuthenticated, requirePermission('purchase_orders.export'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      // Get the purchase order
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      
      // Get the related requisition
      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (!requisition) {
        return res.status(404).json({ message: "Related requisition not found" });
      }
      
      // Get all related data
      const project = await storage.getProject(requisition.projectId);
      const supplier = await storage.getSupplier(requisition.supplierId!);
      const requester = await storage.getUser(requisition.requestedById!);
      const items = await storage.getRequisitionItems(requisition.id);
      
      if (!project || !supplier || !requester || !items.length) {
        return res.status(400).json({ 
          message: "Missing required data to generate WCS export",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasRequester: !!requester,
            itemCount: items.length
          }
        });
      }

      const purchaseOrderData = {
        ...purchaseOrder,
        requisition,
        project,
        supplier,
        items,
        requestedBy: requester
      };

      const excelBuffer = await generateWCSExport(purchaseOrderData);
      
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${purchaseOrder.poNumber}_WCS_Export.xlsx"`);
      res.send(excelBuffer);
    } catch (error) {
      console.error("Error generating WCS export:", error);
      res.status(500).json({ message: "Failed to generate WCS export" });
    }
  });
  
  // Email a purchase order to supplier
  app.post('/api/purchase-orders/:id/email', isAuthenticated, requirePermission('purchase_orders.email'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }
      
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      
      // Get all required data
      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (!requisition) {
        return res.status(400).json({ message: "Related requisition not found" });
      }
      
      const project = await storage.getProject(requisition.projectId);
      const supplier = await storage.getSupplier(requisition.supplierId!);
      const user = await storage.getUser(req.user.id || req.user.claims?.sub);
      const items = await storage.getRequisitionItems(requisition.id);
      
      // Get depot information if a depot was selected
      let depot = null;
      if (requisition.supplierDepotId) {
        depot = await storage.getSupplierDepot(requisition.supplierDepotId);
      }
      
      if (!project || !supplier || !user || !items.length) {
        return res.status(400).json({ 
          message: "Missing required data to email purchase order",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasUser: !!user,
            itemCount: items.length,
            hasDepot: !!depot
          }
        });
      }
      
      // Get the requester (person who raised the requisition)
      const requester = await storage.getUser(requisition.requestedById!);
      if (!requester) {
        return res.status(400).json({ message: "Requester not found" });
      }
      
      // Generate PDF
      const pdfBuffer = await generatePDF('purchaseOrder', {
        purchaseOrder,
        requisition,
        deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
        items,
        project,
        supplier,
        depot,
        approver: user,
        user: requester
      });
      
      // Define recipients - use depot email if depot is selected, otherwise supplier email
      const procurementEmail = await companyProcurementEmail();
      const requesterEmail = requester.email;
      const recipientEmail = depot ? depot.email : supplier.email;
      const recipientName = depot ? `${supplier.name} - ${depot.name}` : supplier.name;
      
      // CRITICAL VALIDATION: Ensure supplier/depot has an email address
      if (!recipientEmail) {
        const missingEmailEntity = depot ? `depot "${depot.name}"` : `supplier "${supplier.name}"`;
        return res.status(400).json({ 
          message: `Cannot send purchase order email: ${missingEmailEntity} has no email address on file. Please add an email address and try again.`,
          error: 'MISSING_RECIPIENT_EMAIL',
          entity: depot ? 'depot' : 'supplier',
          entityName: depot ? depot.name : supplier.name
        });
      }
      
      console.log(`QUEUE SEND: Purchase order email to: ${recipientEmail} (${depot ? 'depot' : 'supplier'}), ${procurementEmail}, ${requesterEmail}`);

      // Queue the email for background processing so the request returns immediately.
      // queueEmail stores the PDF attachment (base64) in the email_queue row and
      // re-attaches it when the background processor sends the email.
      const { emailQueueService } = await import('./emailQueue');
      console.log('Queueing PURCHASE ORDER EMAIL with data:', {
        to: recipientEmail,
        cc: [procurementEmail, requesterEmail].filter(Boolean).join(','),
        subject: `Purchase Order: ${purchaseOrder.poNumber}`,
        emailType: 'purchase_order',
        entityId: id,
        createdBy: req.user.id,
        hasAttachments: !!pdfBuffer,
        recipientType: depot ? 'depot' : 'supplier'
      });

      try {
        const queueId = await emailQueueService.queueEmail({
          to: recipientEmail,
          cc: [procurementEmail, requesterEmail].filter(Boolean).join(','),
          subject: `Purchase Order: ${purchaseOrder.poNumber}`,
          text: `A purchase order (${purchaseOrder.poNumber}) has been issued for ${project.name}. Please see attached PDF for details.`,
          html: `
            <h1>Purchase Order: ${purchaseOrder.poNumber}</h1>
            <p>Dear ${recipientName},</p>
            <p>We are pleased to issue the attached purchase order for the following:</p>
            <ul>
              <li><strong>Purchase Order Number:</strong> ${purchaseOrder.poNumber}</li>
              <li><strong>Project:</strong> ${project.name} (${project.contractNumber || 'No contract number'})</li>
              <li><strong>Total Amount:</strong> £${purchaseOrder.totalAmount}</li>
              ${depot ? `<li><strong>Depot:</strong> ${depot.name}</li>` : ''}
            </ul>
            <p>Please download the attached PDF to view complete purchase order details: <strong>${purchaseOrder.poNumber}.pdf</strong></p>
            <p>For any questions, please contact us at ${procurementEmail}.</p>
            <p>Regards,<br>${htmlEscape(await companyName())}</p>
          `,
          attachments: [
            {
              filename: `${purchaseOrder.poNumber}.pdf`,
              content: pdfBuffer
            }
          ],
          emailType: 'purchase_order',
          entityId: id,
          createdBy: req.user.id
        });

        console.log(`✅ PURCHASE ORDER EMAIL QUEUED - PO: ${purchaseOrder.poNumber}, Queue ID: ${queueId}, To: ${recipientEmail}`);
        invalidateCache('/api/purchase-orders/email-status');
        res.json({
          message: "Purchase order email queued for sending",
          recipients: [recipientEmail, procurementEmail, requesterEmail].filter(Boolean),
          recipientType: depot ? 'depot' : 'supplier',
          recipientName: recipientName,
          recipientEmail: recipientEmail,
          queued: true,
          success: true
        });
      } catch (queueError) {
        // queueEmail only throws on validation/DB-insert failure (rare).
        console.error(`❌ PURCHASE ORDER EMAIL QUEUE FAILED - PO: ${purchaseOrder.poNumber}, Error:`, queueError);
        await ErrorLogger.logError(
          queueError instanceof Error ? queueError : new Error(`Failed to queue purchase order email: ${String(queueError)}`),
          req.user.id,
          req.user.email,
          req.originalUrl,
          {
            endpoint: '/api/purchase-orders/:id/email',
            method: 'POST',
            requestBody: {
              poNumber: purchaseOrder.poNumber,
              recipientEmail,
              recipientType: depot ? 'depot' : 'supplier',
              error: queueError instanceof Error ? queueError.message : String(queueError)
            }
          }
        );

        res.status(500).json({
          message: "Failed to queue purchase order email. Please try again or contact support.",
          error: queueError instanceof Error ? queueError.message : String(queueError),
          poNumber: purchaseOrder.poNumber,
          success: false
        });
      }
    } catch (error) {
      console.error("Error emailing purchase order:", error);
      console.error("Error details:", error instanceof Error ? error.message : String(error));
      console.error("Error stack:", error instanceof Error ? error.stack : undefined);
      res.status(500).json({
        message: "Failed to email purchase order",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Bulk email multiple purchase orders
  app.post('/api/purchase-orders/bulk-email', isAuthenticated, requirePermission('purchase_orders.email'), async (req: any, res) => {
    try {
      console.log('Full request body:', JSON.stringify(req.body, null, 2));
      
      let orderIds = req.body.orderIds;
      
      // Handle case where body might be double-stringified
      if (typeof req.body === 'string') {
        try {
          const parsed = JSON.parse(req.body);
          orderIds = parsed.orderIds;
        } catch (e) {
          return res.status(400).json({ message: "Invalid JSON in request body" });
        }
      }
      
      // Handle case where orderIds might be in body.body (nested)
      if (!orderIds && req.body.body) {
        try {
          const parsed = typeof req.body.body === 'string' ? JSON.parse(req.body.body) : req.body.body;
          orderIds = parsed.orderIds;
        } catch (e) {
          console.log('Failed to parse nested body:', e instanceof Error ? e.message : String(e));
        }
      }
      
      console.log('Extracted orderIds:', orderIds);
      console.log('OrderIds type:', typeof orderIds);
      console.log('Is array:', Array.isArray(orderIds));
      
      // Ensure orderIds is an array
      let processedOrderIds = orderIds;
      if (!Array.isArray(orderIds)) {
        if (typeof orderIds === 'string') {
          processedOrderIds = [orderIds];
        } else {
          console.log('Invalid order IDs format:', orderIds);
          return res.status(400).json({ message: "Invalid order IDs format - expected array" });
        }
      }
      
      if (processedOrderIds.length === 0) {
        return res.status(400).json({ message: "No order IDs provided" });
      }

      console.log(`Processing bulk email for ${processedOrderIds.length} purchase orders`);
      
      let queued = 0;
      let failed = 0;
      const results = [];
      
      for (const orderId of processedOrderIds) {
        try {
          const id = parseInt(orderId);
          if (isNaN(id)) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Invalid order ID' });
            continue;
          }
          
          const purchaseOrder = await storage.getPurchaseOrder(id);
          if (!purchaseOrder) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Purchase order not found' });
            continue;
          }
          
          // Get all required data
          const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
          if (!requisition) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Related requisition not found' });
            continue;
          }
          
          const project = await storage.getProject(requisition.projectId);
          const supplier = await storage.getSupplier(requisition.supplierId!);
          const user = await storage.getUser(req.user.id || req.user.claims?.sub);
          const items = await storage.getRequisitionItems(requisition.id);
          
          // Get depot information if a depot was selected
          let depot = null;
          if (requisition.supplierDepotId) {
            depot = await storage.getSupplierDepot(requisition.supplierDepotId);
          }
          
          if (!project || !supplier || !user || !items.length) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Missing required data' });
            continue;
          }
          
          // Get the requester
          const requester = await storage.getUser(requisition.requestedById!);
          if (!requester) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Requester not found' });
            continue;
          }
          
          // Generate PDF for this purchase order
          const pdfBuffer = await generatePDF('purchaseOrder', {
            purchaseOrder,
            requisition,
            deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
            items,
            project,
            supplier,
            depot,
            approver: user,
            user: requester
          });
          
          // Define recipients - use depot email if depot is selected, otherwise supplier email
          const procurementEmail = await companyProcurementEmail();
          const requesterEmail = requester.email;
          const recipientEmail = depot ? depot.email : supplier.email;
          const recipientName = depot ? `${supplier.name} - ${depot.name}` : supplier.name;
          
          // CRITICAL VALIDATION: Ensure supplier/depot has an email address
          if (!recipientEmail) {
            const missingEmailEntity = depot ? `depot "${depot.name}"` : `supplier "${supplier.name}"`;
            failed++;
            results.push({ 
              orderId, 
              status: 'failed', 
              error: `${missingEmailEntity} has no email address on file`,
              poNumber: purchaseOrder.poNumber
            });
            console.error(`❌ Cannot email PO ${purchaseOrder.poNumber}: ${missingEmailEntity} has no email address`);
            continue;
          }
          
          console.log(`Queueing email for PO ${purchaseOrder.poNumber} to: ${recipientEmail} (${depot ? 'depot' : 'supplier'}), ${procurementEmail}, ${requesterEmail}`);
          
          // Queue email for background processing - faster bulk operations
          console.log(`Bulk email - BACKGROUND QUEUE for order ID ${orderId}`);
          const { emailQueueService } = await import('./emailQueue');
          const queueId = await emailQueueService.queueEmail({
            to: recipientEmail,
            cc: [procurementEmail, requesterEmail].filter(Boolean).join(','),
            subject: `Purchase Order: ${purchaseOrder.poNumber}`,
            text: `A purchase order (${purchaseOrder.poNumber}) has been issued for ${project.name}. Please see attached PDF for details.`,
            html: `
              <h1>Purchase Order: ${purchaseOrder.poNumber}</h1>
              <p>Dear ${recipientName},</p>
              <p>We are pleased to issue the attached purchase order for the following:</p>
              <ul>
                <li><strong>Purchase Order Number:</strong> ${purchaseOrder.poNumber}</li>
                <li><strong>Project:</strong> ${project.name} (${project.contractNumber || 'No contract number'})</li>
                <li><strong>Issue Date:</strong> ${formatDate(new Date(purchaseOrder.issueDate ?? Date.now()))}</li>
                <li><strong>Total Amount:</strong> £${purchaseOrder.totalAmount}</li>
                ${depot ? `<li><strong>Depot:</strong> ${depot.name}</li>` : ''}
              </ul>
              <p>Please review the attached purchase order for complete details.</p>
              <p>For any questions, please contact us at ${procurementEmail}.</p>
              <p>Regards,<br>${htmlEscape(await companyName())}</p>
            `,
            attachments: [
              {
                filename: `${purchaseOrder.poNumber}.pdf`,
                content: pdfBuffer
              }
            ],
            emailType: 'purchase_order',
            entityId: id,
            createdBy: req.user.id
          });
          
          console.log(`Bulk email - QUEUE SUCCESS for order ID ${orderId} to ${recipientEmail} (${depot ? 'depot' : 'supplier'}) - Queue ID: ${queueId}`);
          queued++;
          results.push({ 
            orderId, 
            status: 'queued', 
            queueId: queueId,
            recipientType: depot ? 'depot' : 'supplier',
            recipientEmail: recipientEmail
          });
          
        } catch (error) {
          console.error(`Error processing order ${orderId}:`, error);
          failed++;
          results.push({ orderId, status: 'failed', error: String(error) });
        }
      }
      
      console.log(`Bulk email processing complete: ${queued} queued for background sending, ${failed} failed`);
      
      // Create summary notification for bulk email operation
      if (queued > 0 || failed > 0) {
        try {
          const userId = req.user.id;
          let notificationMessage = '';
          let notificationType = 'info';
          
          if (failed === 0) {
            notificationMessage = `Successfully queued ${queued} purchase order emails for background sending`;
            notificationType = 'success';
          } else if (queued === 0) {
            notificationMessage = `Failed to queue ${failed} purchase order emails`;
            notificationType = 'error';
          } else {
            notificationMessage = `Queued ${queued} emails for background sending, ${failed} failed`;
            notificationType = 'warning';
          }
          
          await notificationService.notifyBulkEmailProcessed(
            userId,
            queued,
            failed,
            orderIds.length
          );
        } catch (error) {
          console.error('Failed to create bulk email notification:', error);
        }
      }
      
      res.json({
        message: `Bulk email processing complete - emails queued for background sending`,
        sent: queued,
        failed,
        total: orderIds.length,
        results
      });
      
    } catch (error) {
      console.error("Error in bulk email:", error);
      res.status(500).json({ message: "Failed to process bulk email" });
    }
  });

  app.post('/api/purchase-orders', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.id || req.user.claims?.sub;
      const user = await storage.getUser(userId);
      
      // Check if user is in finance or admin team (FC outranks finance — included)
      if (!user || !(await can(user, 'purchase_orders.create'))) {
        return res.status(403).json({ message: "Only finance and admin team members can create purchase orders" });
      }
      
      // "Submit & send to supplier" sets this true; plain "Submit PO" sends false so no
      // email goes to the supplier. Defaults to true to preserve older callers.
      const sendToSupplier = req.body?.sendToSupplier !== false;

      const purchaseOrderData = insertPurchaseOrderSchema.parse({
        ...req.body,
        approvedById: userId
      });

      // Check if requisition exists
      const requisition = await storage.getRequisition(purchaseOrderData.requisitionId);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }

      // Snapshot the Financial Controller's allocation note onto the PO if not supplied.
      if (!purchaseOrderData.financialControllerNote && requisition.financialControllerNote) {
        purchaseOrderData.financialControllerNote = requisition.financialControllerNote;
      }
      
      // Check if requisition already has a purchase order
      const existingPO = await storage.getPurchaseOrderByRequisition(purchaseOrderData.requisitionId);
      if (existingPO) {
        return res.status(400).json({ message: "This requisition already has a purchase order" });
      }

      // Enforce the workflow: a PO can only be raised AFTER the Financial Controller has
      // reviewed and approved. A requisition still awaiting FC (contracts_approved) or earlier
      // can never have a purchase order.
      if (requisition.status?.toLowerCase() !== 'financial_controller_approved') {
        return res.status(400).json({
          message: "This requisition must be approved by the Financial Controller before a purchase order can be raised.",
        });
      }

      // Block PO creation against a completed project. This also catches requisitions
      // that were raised before the project was closed.
      const orderProject = await storage.getProject(requisition.projectId);
      if (!orderProject) {
        return res.status(404).json({ message: "Project not found" });
      }
      if (isProjectClosedForOrdering(orderProject.status)) {
        return res.status(400).json({
          message: `Cannot raise a purchase order: project "${orderProject.name}" is completed.`
        });
      }

      // Block PO creation if the subcontractor on this requisition has expired compliance items
      if (requisition.subcontractorId) {
        const compliance = await storage.getSubcontractorComplianceStatus(requisition.subcontractorId);
        if (!compliance.compliant) {
          return res.status(400).json({
            message: "Cannot create purchase order: subcontractor has expired compliance items",
            issues: compliance.issues
          });
        }
      }

      // Create the purchase order (will throw error if duplicate PO number)
      let purchaseOrder;
      try {
        purchaseOrder = await storage.createPurchaseOrder(purchaseOrderData);
        
        // Note: Removed automatic change tracking for business operations
      } catch (error: any) {
        // If PO creation fails due to duplicate number, return error without modifying requisition
        if (error.message && error.message.includes('already exists')) {
          return res.status(400).json({ 
            message: error.message,
            error: 'DUPLICATE_PO_NUMBER'
          });
        }
        throw error; // Re-throw other errors
      }
      
      // Only proceed with email and requisition update if PO was successfully created
      // Update requisition status to 'processed' since PO has been created
      await storage.updateRequisition(requisition.id, { status: 'processed' });

      // Respond immediately — the UI must never wait on PDF generation or email delivery.
      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/dashboard');
      invalidateCache('/api/requisitions');
      res.status(201).json(purchaseOrder);

      // Everything below runs in the background (fire-and-forget). Failures are logged only.
      void (async () => {
       try {
      // Send email to supplier and requester
      const project = await storage.getProject(requisition.projectId);
      const supplier = await storage.getSupplier(requisition.supplierId!);
      const requester = await storage.getUser(requisition.requestedById!);
      const items = await storage.getRequisitionItems(requisition.id);
      
      // Check if requisition has a depot selected - if so, use depot email
      let depot = null;
      if (requisition.supplierDepotId) {
        depot = await storage.getSupplierDepot(requisition.supplierDepotId);
      }
      
      // Determine recipient email: use depot email if available, otherwise supplier email
      const recipientEmail = depot?.email || supplier?.email;
      const recipientName = depot?.name || supplier?.name;
      
      if (sendToSupplier && project && supplier && requester && recipientEmail) {
        // Generate PDF with depot info
        const pdfBuffer = await generatePDF('purchaseOrder', {
          purchaseOrder,
          requisition,
          deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
          items,
          project,
          supplier,
          depot: depot,
          approver: user,
          user: requester
        });
        
        // Import email service for immediate sending
        const { emailQueueService } = await import('./emailQueue');
        const procurementEmail = await companyProcurementEmail();
        
        // Send email to supplier/depot immediately
        console.log(`AUTO-SEND PO EMAIL: Sending ${purchaseOrder.poNumber} to ${recipientEmail}${depot ? ` (depot: ${depot.name})` : ''}`);
        
        const supplierEmailResult = await emailQueueService.sendEmailImmediately({
          to: recipientEmail,
          cc: procurementEmail,
          subject: `Purchase Order: ${purchaseOrder.poNumber}`,
          text: `A new purchase order (${purchaseOrder.poNumber}) has been issued for ${project.name}. Please see attached PDF for details.`,
          html: `
            <h1>Purchase Order: ${purchaseOrder.poNumber}</h1>
            <p>Dear ${recipientName},</p>
            <p>We are pleased to issue the attached purchase order for the following:</p>
            <ul>
              <li><strong>Purchase Order Number:</strong> ${purchaseOrder.poNumber}</li>
              <li><strong>Project:</strong> ${project.name} (${project.contractNumber || 'No contract number'})</li>
              <li><strong>Total Amount:</strong> £${purchaseOrder.totalAmount}</li>
            </ul>
            <p>Please review the attached purchase order for complete details.</p>
            <p>Regards,<br>${htmlEscape(await companyName())}</p>
          `,
          attachments: [
            {
              filename: `${purchaseOrder.poNumber}.pdf`,
              content: pdfBuffer
            }
          ],
          emailType: 'purchase_order',
          entityId: purchaseOrder.id,
          createdBy: userId
        });
        
        if (supplierEmailResult.success) {
          console.log(`✅ AUTO-SEND PO EMAIL SUCCESS: ${purchaseOrder.poNumber} sent to ${recipientEmail}`);
        } else {
          console.error(`❌ AUTO-SEND PO EMAIL FAILED: ${purchaseOrder.poNumber} to ${recipientEmail}:`, supplierEmailResult.error);
        }
        
        // Send email to requester immediately
        if (requester.email) {
          const requesterEmailResult = await emailQueueService.sendEmailImmediately({
            to: requester.email,
            subject: `Your Requisition ${requisition.requisitionNumber} has been approved`,
            text: `Your purchase requisition (${requisition.requisitionNumber}) has been approved and Purchase Order ${purchaseOrder.poNumber} has been issued.`,
            html: `
              <h1>Requisition Approved</h1>
              <p>Your purchase requisition (${requisition.requisitionNumber}) has been approved.</p>
              <p>Purchase Order ${purchaseOrder.poNumber} has been issued to ${recipientName}.</p>
              <p>Please see the attached purchase order for details.</p>
            `,
            attachments: [
              {
                filename: `${purchaseOrder.poNumber}.pdf`,
                content: pdfBuffer
              }
            ],
            emailType: 'requisition_approved',
            entityId: requisition.id,
            createdBy: userId
          });
          
          if (requesterEmailResult.success) {
            console.log(`✅ AUTO-SEND REQUESTER EMAIL SUCCESS: ${requisition.requisitionNumber} notification sent to ${requester.email}`);
          } else {
            console.error(`❌ AUTO-SEND REQUESTER EMAIL FAILED:`, requesterEmailResult.error);
          }
        }
      } else if (!recipientEmail) {
        console.warn(`⚠️ PO EMAIL SKIPPED: No email address available for ${purchaseOrder.poNumber} - supplier: ${supplier?.email}, depot: ${depot?.email}`);
      }
       } catch (bgErr) {
         console.error(`Background PO email failed for ${purchaseOrder.poNumber}:`, bgErr);
       }
      })();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating purchase order:", error);
      if (!res.headersSent) {
        res.status(500).json({ message: "Failed to create purchase order" });
      }
    }
  });

  // Update purchase order
  // Issue a Pending PO (finance/admin): Finance has keyed the item into QuickBooks and is
  // now issuing the PO. pending → issued, and the linked requisition is completed.
  app.post('/api/purchase-orders/:id/issue', isAuthenticated, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      if (!(await can(req.user, 'purchase_orders.issue'))) {
        return res.status(403).json({ message: "Only admin and finance users can issue purchase orders" });
      }

      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }

      if (purchaseOrder.status !== 'pending') {
        return res.status(400).json({
          message: `Only pending purchase orders can be issued (current status: ${purchaseOrder.status}).`
        });
      }

      const issuer = await storage.getUser(req.user.id);
      const issuerName = issuer
        ? `${issuer.firstName || ''} ${issuer.lastName || ''}`.trim() || issuer.email
        : `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email;
      const now = new Date();

      const updatedOrder = await storage.updatePurchaseOrder(id, {
        status: 'issued',
        issuedById: req.user.id,
        issuedByName: issuerName,
        issuedAt: now,
        issueDate: now.toISOString().split('T')[0],
      } as any);

      if (!updatedOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }

      // Complete the linked requisition.
      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (requisition) {
        await storage.updateRequisition(requisition.id, { status: 'processed' });
      }

      // Log the issue event.
      try {
        const project = requisition ? await storage.getProject(requisition.projectId) : undefined;
        const supplier = requisition?.supplierId ? await storage.getSupplier(requisition.supplierId) : undefined;
        await storage.createSystemLog({
          userId: req.user.id,
          userName: issuerName,
          userEmail: req.user.email,
          action: 'purchase_order_issued',
          entityType: 'purchase_order',
          entityId: updatedOrder.id,
          entityNumber: updatedOrder.poNumber,
          details: {
            requisitionNumber: requisition?.requisitionNumber,
            projectName: project?.name,
            supplierName: supplier?.name,
            totalAmount: updatedOrder.totalAmount
          },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined
        });
      } catch (logError) {
        console.error("Error logging PO issue:", logError);
      }

      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/requisitions');
      invalidateCache('/api/dashboard');
      res.json(updatedOrder);
    } catch (error) {
      console.error("Error issuing purchase order:", error);
      res.status(500).json({ message: "Failed to issue purchase order" });
    }
  });

  app.put('/api/purchase-orders/:id', isAuthenticated, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      // Check if user is finance or admin (FC outranks finance — included)
      if (!(await can(req.user, 'purchase_orders.edit'))) {
        return res.status(403).json({ message: "Only admin and finance users can update purchase orders" });
      }

      // Validate the request body
      const updateSchema = z.object({
        projectId: z.number().positive().optional(),
        poNumber: z.string().min(1).optional(),
        issueDate: z.string().optional(),
        status: z.enum(["draft", "issued", "confirmed", "delivered", "completed", "cancelled", "on_hold"]).optional(),
        totalAmount: z.string().optional(),
        items: z.array(z.object({
          id: z.number().optional(),
          description: z.string().min(1),
          quantity: z.coerce.number().positive(),
          unit: z.string().min(1),
          unitPrice: z.coerce.number().positive(),
        })).optional(),
      });

      const validatedData = updateSchema.parse(req.body);

      // Get existing purchase order
      const existingOrder = await storage.getPurchaseOrder(id);
      if (!existingOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }

      // Get the purchase order to find related requisition
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }

      // If items are being updated, handle requisition items update
      if (validatedData.items) {
        // Update requisition items
        await storage.deleteRequisitionItems(purchaseOrder.requisitionId);
        const itemsForRequisition = validatedData.items.map(item => ({
          description: item.description,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitPrice,
          totalPrice: Number((item.quantity * item.unitPrice).toFixed(2)),
        }));
        await storage.createRequisitionItems(purchaseOrder.requisitionId, itemsForRequisition);

        // Calculate total from items if not provided
        if (!validatedData.totalAmount && validatedData.items.length > 0) {
          const total = validatedData.items.reduce((sum, item) => {
            return sum + (item.quantity * item.unitPrice);
          }, 0);
          validatedData.totalAmount = total.toFixed(2);
        }
      }

      // Update the related requisition with projectId and/or total amount
      const requisitionUpdateData: any = {};
      if (validatedData.projectId) {
        requisitionUpdateData.projectId = validatedData.projectId;
      }
      if (validatedData.totalAmount) {
        requisitionUpdateData.totalAmount = validatedData.totalAmount;
      }
      
      if (Object.keys(requisitionUpdateData).length > 0) {
        await storage.updateRequisition(purchaseOrder.requisitionId, requisitionUpdateData);
      }

      // Update the purchase order (excluding items and projectId from the data)
      const { items, projectId, ...purchaseOrderData } = validatedData;
      const updatedOrder = await storage.updatePurchaseOrder(id, purchaseOrderData);
      if (!updatedOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }

      invalidateCache('/api/dashboard');
      res.json(updatedOrder);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating purchase order:", error);
      res.status(500).json({ message: "Failed to update purchase order" });
    }
  });

  // Delete a purchase order with audit trail
  app.delete('/api/purchase-orders/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.id || req.user.claims?.sub;
      const user = await storage.getUser(userId);
      
      // Check if user is admin or financial_controller (FC has admin-level delete; finance cannot delete)
      if (!user || !(await can(user, 'purchase_orders.delete'))) {
        return res.status(403).json({ message: "Only admin users can delete purchase orders" });
      }

      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      const { reason } = req.body;
      if (!reason || reason.trim().length === 0) {
        return res.status(400).json({ message: "Deletion reason is required" });
      }

      // Get the purchase order first to verify it exists
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }

      // Get user info for audit trail
      const userInfo = {
        userId: user.id,
        userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        ipAddress: getClientIp(req),
        userAgent: req.get('User-Agent')
      };

      // Delete the purchase order with audit trail
      const deleted = await storage.deletePurchaseOrder(id, reason, userInfo);
      if (!deleted) {
        return res.status(500).json({ message: "Failed to delete purchase order" });
      }

      // Log the deletion
      console.log(`Purchase order ${purchaseOrder.poNumber} deleted by user ${userInfo.userName} (${userId}) - Reason: ${reason}`);

      invalidateCache('/api/dashboard');
      res.json({ 
        message: "Purchase order deleted successfully",
        auditTrail: {
          action: 'deleted',
          performedBy: userInfo.userName,
          reason: reason,
          timestamp: new Date().toISOString()
        }
      });
    } catch (error) {
      console.error("Error deleting purchase order:", error);
      res.status(500).json({ message: "Failed to delete purchase order" });
    }
  });

  // Get purchase order audit trail
  app.get('/api/purchase-orders/audit-trail/:poNumber?', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin (only admin can view audit trails)
      if (!(await can(req.user, 'purchase_orders.audit_trail'))) {
        return res.status(403).json({ message: "Only admin users can view audit trails" });
      }

      const poNumber = req.params.poNumber;
      const auditTrail = await storage.getPurchaseOrderAuditTrail(poNumber);

      res.json(auditTrail);
    } catch (error) {
      console.error("Error fetching purchase order audit trail:", error);
      res.status(500).json({ message: "Failed to fetch audit trail" });
    }
  });

  // Email configuration test route (admin only)
  app.post('/api/test/email', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'system.maintenance'))) {
        return res.status(403).json({ message: "Only admin users can test email configuration" });
      }

      const nodemailer = (await import('nodemailer')).default;
      
      const emailUser = process.env.EMAIL_USER;
      const emailPass = process.env.EMAIL_PASS;
      const smtpHost = process.env.EMAIL_HOST;
      const smtpPort = parseInt(process.env.EMAIL_PORT || '587');

      if (!emailUser || !emailPass || !smtpHost) {
        return res.status(500).json({ 
          success: false, 
          message: 'Missing email environment variables',
          config: { host: smtpHost, port: smtpPort, user: emailUser, hasPassword: !!emailPass }
        });
      }

      // Test different configurations
      const configs = [
        {
          name: 'STARTTLS (Standard)',
          config: {
            host: smtpHost,
            port: smtpPort,
            secure: false,
            requireTLS: true,
            auth: { user: emailUser, pass: emailPass }
          }
        },
        {
          name: 'STARTTLS (Alternative)',
          config: {
            host: smtpHost,
            port: smtpPort,
            secure: false,
            auth: { user: emailUser, pass: emailPass }
          }
        }
      ];

      const results = [];
      for (const { name, config } of configs) {
        try {
          const transporter = nodemailer.createTransport(config);
          await transporter.verify();
          results.push({ name, success: true, message: 'Connection successful' });
        } catch (error) {
          results.push({ 
            name, 
            success: false, 
            message: error instanceof Error ? error.message : String(error)
          });
        }
      }

      res.json({
        success: results.some(r => r.success),
        message: 'Email configuration test completed',
        config: { host: smtpHost, port: smtpPort, user: emailUser },
        results
      });

    } catch (error) {
      console.error("Email test failed:", error);
      res.status(500).json({ 
        success: false, 
        message: "Email test failed", 
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Change log routes
  app.get('/api/change-logs', isAuthenticated, requirePermission('changelog.view'), async (req: any, res) => {
    try {
      const { changeLogs, userChangeLogReads } = await import('@shared/schema');
      const { eq, desc, and, isNull } = await import('drizzle-orm');
      
      // Get all visible change logs for the user's role
      const userRole = req.user.role;
      const logs = await db
        .select({
          id: changeLogs.id,
          version: changeLogs.version,
          type: changeLogs.type,
          title: changeLogs.title,
          description: changeLogs.description,
          howToUse: changeLogs.howToUse,
          impact: changeLogs.impact,
          affectedRoles: changeLogs.affectedRoles,
          isVisible: changeLogs.isVisible,
          releaseDate: changeLogs.releaseDate,
          createdBy: changeLogs.createdBy,
          createdAt: changeLogs.createdAt,
          updatedAt: changeLogs.updatedAt,
          readAt: userChangeLogReads.readAt,
        })
        .from(changeLogs)
        .leftJoin(
          userChangeLogReads,
          and(
            eq(userChangeLogReads.changeLogId, changeLogs.id),
            eq(userChangeLogReads.userId, req.user.id)
          )
        )
        .where(
          and(
            eq(changeLogs.isVisible, true),
            // Check if user's role is in affectedRoles array
            // This is a simplified check - in production you might want more sophisticated JSON querying
            eq(changeLogs.isVisible, true)
          )
        )
        .orderBy(desc(changeLogs.releaseDate), desc(changeLogs.createdAt));

      // Add isRead property to each log
      const logsWithReadStatus = logs.map(log => ({
        ...log,
        isRead: !!log.readAt,
        affectedRoles: typeof log.affectedRoles === 'string' 
          ? JSON.parse(log.affectedRoles) 
          : log.affectedRoles || ["admin", "finance", "requester"]
      })).filter(log => 
        // Filter by user role
        changelogTargetsRole(log.affectedRoles, userRole)
      );

      res.json(logsWithReadStatus);
    } catch (error) {
      console.error("Failed to fetch change logs:", error);
      res.status(500).json({ message: "Failed to fetch change logs" });
    }
  });

  // Mark change log as read
  app.post('/api/change-logs/:id/mark-read', isAuthenticated, async (req: any, res) => {
    try {
      const { userChangeLogReads } = await import('@shared/schema');
      const changeLogId = parseInt(req.params.id);
      
      if (isNaN(changeLogId)) {
        return res.status(400).json({ message: "Invalid change log ID" });
      }

      // Insert or update read status
      await db
        .insert(userChangeLogReads)
        .values({
          userId: req.user.id,
          changeLogId,
        })
        .onConflictDoNothing(); // Ignore if already exists

      res.json({ success: true, message: "Change log marked as read" });
    } catch (error) {
      console.error("Failed to mark change log as read:", error);
      res.status(500).json({ message: "Failed to mark change log as read" });
    }
  });

  // Mark all change logs as read
  app.post('/api/change-logs/mark-all-read', isAuthenticated, async (req: any, res) => {
    try {
      const { changeLogs, userChangeLogReads } = await import('@shared/schema');
      const { eq, and, notExists } = await import('drizzle-orm');
      
      // Get all visible change logs that user hasn't read yet
      const unreadLogs = await db
        .select({ id: changeLogs.id })
        .from(changeLogs)
        .where(
          and(
            eq(changeLogs.isVisible, true),
            notExists(
              db.select().from(userChangeLogReads)
                .where(
                  and(
                    eq(userChangeLogReads.userId, req.user.id),
                    eq(userChangeLogReads.changeLogId, changeLogs.id)
                  )
                )
            )
          )
        );

      // Mark all unread logs as read
      if (unreadLogs.length > 0) {
        const readEntries = unreadLogs.map(log => ({
          userId: req.user.id,
          changeLogId: log.id,
        }));

        await db.insert(userChangeLogReads).values(readEntries).onConflictDoNothing();
      }

      res.json({ success: true, message: "All change logs marked as read", count: unreadLogs.length });
    } catch (error) {
      console.error("Failed to mark all change logs as read:", error);
      res.status(500).json({ message: "Failed to mark all change logs as read" });
    }
  });

  // Admin only: Create change log entry
  app.post('/api/change-logs', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: "Only admin users can create change logs" });
      }

      const { insertChangeLogSchema, changeLogs } = await import('@shared/schema');
      
      const validatedData = insertChangeLogSchema.parse({
        ...req.body,
        createdBy: req.user.id,
      });

      const [newChangeLog] = await db
        .insert(changeLogs)
        .values({
          ...validatedData,
          releaseDate: validatedData.releaseDate.toISOString().split('T')[0],
        })
        .returning();

      res.status(201).json({ success: true, changeLog: newChangeLog });
    } catch (error) {
      console.error("Failed to create change log:", error);
      res.status(500).json({ message: "Failed to create change log" });
    }
  });

  // Sync changelog entries from git commits (admin only)
  app.post('/api/change-logs/sync-git', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: 'Only admin users can sync changelogs from git' });
      }

      // Find most recent changelog entry to determine --since date (desc so we get newest, not oldest)
      const [latestEntry] = await db
        .select({ releaseDate: changeLogs.releaseDate })
        .from(changeLogs)
        .orderBy(desc(changeLogs.releaseDate))
        .limit(1);

      const since = latestEntry?.releaseDate
        ? new Date(latestEntry.releaseDate)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const sinceStr = since.toISOString().split('T')[0];

      let gitOutput = '';
      try {
        gitOutput = execSync(
          `git log --oneline --no-merges --since="${sinceStr}"`,
          { encoding: 'utf8', timeout: 10000, cwd: process.cwd() }
        ).trim();
      } catch {
        return res.status(500).json({ message: 'Failed to read git log — is this a git repository?' });
      }

      if (!gitOutput) {
        return res.json({ created: 0, entries: [] });
      }

      const commitGroups: Record<string, string[]> = {};
      for (const line of gitOutput.split('\n')) {
        const message = line.replace(/^[a-f0-9]+\s+/, '').trim();
        if (!message) continue;
        let type: 'feature' | 'bugfix' | 'security' | 'improvement' = 'improvement';
        if (/^feat(\(.*?\))?:/i.test(message)) type = 'feature';
        else if (/^fix(\(.*?\))?:/i.test(message)) type = 'bugfix';
        else if (/^security(\(.*?\))?:/i.test(message)) type = 'security';
        else if (/^(refactor|perf|chore|improvement)(\(.*?\))?:/i.test(message)) type = 'improvement';
        if (!commitGroups[type]) commitGroups[type] = [];
        commitGroups[type].push(message);
      }

      if (Object.keys(commitGroups).length === 0) {
        return res.json({ created: 0, entries: [] });
      }

      const today = new Date();
      const version = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
      const releaseDateStr = today.toISOString().split('T')[0]; // YYYY-MM-DD string — what date() column needs

      const existing = await db
        .select({ type: changeLogs.type, version: changeLogs.version })
        .from(changeLogs)
        .where(eq(changeLogs.version, version));
      const existingKeys = new Set(existing.map((e: any) => `${e.version}:${e.type}`));

      const impactMap: Record<string, 'low' | 'medium' | 'high'> = {
        security: 'high', feature: 'medium', bugfix: 'low', improvement: 'low',
      };
      const created: string[] = [];

      for (const [type, messages] of Object.entries(commitGroups)) {
        if (existingKeys.has(`${version}:${type}`)) continue;
        const firstMsg = messages[0].replace(/^[a-z]+(\(.*?\))?:\s*/i, '');
        const title = firstMsg.charAt(0).toUpperCase() + firstMsg.slice(1);
        const description = messages.map(m => `• ${m}`).join('\n');

        // Insert directly — no Zod parse, pass releaseDate as YYYY-MM-DD string
        await db.insert(changeLogs).values({
          version,
          type: type as any,
          title,
          description,
          impact: impactMap[type] ?? 'low',
          affectedRoles: ['admin', 'finance', 'operations', 'requester', 'contracts_manager'],
          status: 'released',
          isVisible: true,
          releaseDate: releaseDateStr,
          createdBy: req.user.id,
        });
        created.push(title);
      }

      res.json({ created: created.length, entries: created });
    } catch (error) {
      console.error('Failed to sync changelog from git:', error);
      res.status(500).json({ message: 'Failed to sync changelog from git' });
    }
  });

  // Email changelog to users (admin only)
  app.post('/api/change-logs/:id/email', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: "Only admin users can email change logs" });
      }

      const { changeLogs, users } = await import('@shared/schema');
      const changeLogId = parseInt(req.params.id);
      
      if (isNaN(changeLogId)) {
        return res.status(400).json({ message: "Invalid change log ID" });
      }

      // Get the change log
      const [changeLog] = await db
        .select()
        .from(changeLogs)
        .where(eq(changeLogs.id, changeLogId));

      if (!changeLog) {
        return res.status(404).json({ message: "Change log not found" });
      }

      // Parse affected roles
      const affectedRoles = typeof changeLog.affectedRoles === 'string' 
        ? JSON.parse(changeLog.affectedRoles) 
        : changeLog.affectedRoles || ["admin", "finance", "requester"];

      // Get all users with affected roles
      const allUsers = await db.select().from(users);
      const targetUsers = allUsers.filter(user => 
        changelogTargetsRole(affectedRoles, user.role)
      );

      if (targetUsers.length === 0) {
        return res.status(400).json({ message: "No users found with the affected roles" });
      }

      // Generate email content
      const emailSubject = `System Update: ${changeLog.title} (${changeLog.version})`;
      
      const getTypeLabel = (type: string) => {
        switch (type) {
          case 'feature': return '🚀 New Feature';
          case 'improvement': return '⚡ Improvement';
          case 'bugfix': return '🐛 Bug Fix';
          case 'security': return '🔒 Security Update';
          default: return '📋 Update';
        }
      };

      const getImpactLabel = (impact: string) => {
        switch (impact) {
          case 'high': return '🔴 High Impact';
          case 'medium': return '🟡 Medium Impact';
          case 'low': return '🟢 Low Impact';
          default: return 'Impact';
        }
      };

      // Format description for better readability in email
      const formatDescription = (text: string) => {
        // Split by double newlines to get paragraphs
        const sections = text.split('\n\n');
        
        return sections.map(section => {
          const trimmed = section.trim();
          
          // Check if this section has bullet points
          const lines = trimmed.split('\n');
          const hasBullets = lines.some(line => line.trim().startsWith('•') || line.trim().startsWith('-'));
          
          if (hasBullets) {
            // Convert to HTML list
            const listItems = lines
              .filter(line => line.trim().startsWith('•') || line.trim().startsWith('-'))
              .map(line => {
                const text = line.replace(/^[•\-]\s*/, '').trim();
                // Convert **bold** to <strong>
                const formatted = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                return `<li style="margin: 8px 0; color: #475569; line-height: 1.6;">${formatted}</li>`;
              })
              .join('');
            
            // Get the intro text (before first bullet)
            const intro = lines.find(line => !line.trim().startsWith('•') && !line.trim().startsWith('-'));
            
            return (intro ? `<p style="margin: 0 0 10px 0; color: #475569; line-height: 1.6;">${intro}</p>` : '') +
                   `<ul style="margin: 10px 0; padding-left: 20px;">${listItems}</ul>`;
          } else if (trimmed.startsWith('**') && trimmed.includes(':**')) {
            // This is a section header like "**What Changed:**"
            const headerText = trimmed.replace(/\*\*(.*?):\*\*/, '<strong>$1:</strong>');
            return `<p style="margin: 15px 0 10px 0; color: #1e293b; font-weight: 600; line-height: 1.6;">${headerText}</p>`;
          } else {
            // Regular paragraph
            const formatted = trimmed.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
            return `<p style="margin: 10px 0; color: #475569; line-height: 1.6;">${formatted}</p>`;
          }
        }).join('');
      };

      const emailHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>System Update</title>
        </head>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background-color: #f5f5f5;">
          <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: 20px auto; background-color: white;">
            <!-- Header -->
            <tr>
              <td style="background-color: #2563eb; padding: 30px; text-align: center;">
                <h1 style="color: white; margin: 0; font-size: 24px;">System Update</h1>
              </td>
            </tr>
            
            <!-- Version Badge -->
            <tr>
              <td style="padding: 20px 30px 10px 30px; text-align: center;">
                <span style="background-color: #e0e7ff; color: #3730a3; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: 600;">
                  Version ${changeLog.version}
                </span>
              </td>
            </tr>
            
            <!-- Title -->
            <tr>
              <td style="padding: 10px 30px 20px 30px; text-align: center;">
                <h2 style="margin: 0; color: #1e293b; font-size: 20px;">${changeLog.title}</h2>
              </td>
            </tr>
            
            <!-- Content -->
            <tr>
              <td style="padding: 0 30px 30px 30px;">
                <div style="background-color: #f8fafc; border-left: 4px solid #2563eb; padding: 20px; margin-bottom: 20px;">
                  <h3 style="margin: 0 0 15px 0; color: #1e293b; font-size: 16px;">What's New:</h3>
                  ${formatDescription(changeLog.description)}
                </div>
                
                ${changeLog.howToUse ? `
                <div style="background-color: #ecfdf5; border-left: 4px solid: #10b981; padding: 20px;">
                  <h3 style="margin: 0 0 15px 0; color: #1e293b; font-size: 16px;">How to Use:</h3>
                  ${formatDescription(changeLog.howToUse)}
                </div>
                ` : ''}
              </td>
            </tr>
            
            <!-- Footer -->
            <tr>
              <td style="background-color: #f1f5f9; padding: 20px 30px; text-align: center; border-top: 1px solid #e2e8f0;">
                <p style="margin: 0; font-size: 14px; color: #64748b;">
                  This update is now live in your Civcon Office system
                </p>
                <p style="margin: 10px 0 0 0; font-size: 12px; color: #94a3b8;">
                  Civcon Civil Engineering Ltd - Procurement Management System
                </p>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `;

      const emailText = `
System Update: ${changeLog.title} (${changeLog.version})

${getTypeLabel(changeLog.type)} • ${getImpactLabel(changeLog.impact)}
Released: ${new Date(changeLog.releaseDate).toLocaleDateString('en-GB')}

What's Changed:
${changeLog.description}

${changeLog.howToUse ? `How to Use:\n${changeLog.howToUse}\n` : ''}

Affected Roles: ${affectedRoles.join(', ')}

This update is now active in your Civcon Office system.
      `;

      // Send emails to all target users
      const emailPromises = targetUsers.map(async (user) => {
        try {
          await sendEmail({
            to: user.email,
            subject: emailSubject,
            text: emailText,
            html: emailHtml,
            emailType: 'changelog_notification',
            entityId: changeLogId,
            createdBy: req.user.id
          });
          return { success: true, email: user.email };
        } catch (error) {
          console.error(`Failed to send changelog email to ${user.email}:`, error);
          return { success: false, email: user.email, error: error instanceof Error ? error.message : String(error) };
        }
      });

      const results = await Promise.allSettled(emailPromises);
      const successes = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
      const failures = results.filter(r => r.status === 'rejected' || (r.status === 'fulfilled' && !r.value.success)).length;

      res.json({
        success: true,
        message: `Changelog emailed to ${successes} users`,
        details: {
          totalUsers: targetUsers.length,
          successful: successes,
          failed: failures,
          affectedRoles: affectedRoles
        }
      });

    } catch (error) {
      console.error("Failed to email changelog:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to email changelog" });
    }
  });

  // Email all changelogs to users (admin only)
  app.post('/api/change-logs/email-all', isAuthenticated, async (req: any, res) => {
    try {
      // Check if user is admin
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: "Only admin users can email change logs" });
      }

      const { changeLogs, users } = await import('@shared/schema');
      
      // First, check if there are pending changes to convert to released
      const pendingChanges = await db
        .select()
        .from(changeLogs)
        .where(eq(changeLogs.status, 'pending'))
        .limit(1);

      if (pendingChanges.length > 0) {
        // Convert pending to released with a proper version number
        const currentDate = new Date();
        const version = `v${currentDate.getFullYear()}.${(currentDate.getMonth() + 1).toString().padStart(2, '0')}.${currentDate.getDate().toString().padStart(2, '0')}`;
        
        await db
          .update(changeLogs)
          .set({
            status: 'released',
            version: version,
            title: 'System Updates and Improvements',
            isVisible: true,
            releaseDate: currentDate.toISOString().split('T')[0],
            updatedAt: currentDate
          })
          .where(eq(changeLogs.id, pendingChanges[0].id));
      }
      
      // Get all visible change logs from the last 30 days or the latest 10
      const recentChangeLogs = await db
        .select()
        .from(changeLogs)
        .where(
          and(
            eq(changeLogs.isVisible, true),
            eq(changeLogs.status, 'released')
          )
        )
        .orderBy(desc(changeLogs.releaseDate), desc(changeLogs.createdAt))
        .limit(10);

      if (recentChangeLogs.length === 0) {
        return res.status(400).json({ message: "No recent change logs found" });
      }

      // Get all users
      const allUsers = await db.select().from(users);
      
      if (allUsers.length === 0) {
        return res.status(400).json({ message: "No users found" });
      }

      // Generate comprehensive email content
      const emailSubject = `Civcon Office - Recent System Updates Summary`;
      
      const changelogs = recentChangeLogs.map(log => {
        const affectedRoles = typeof log.affectedRoles === 'string' 
          ? JSON.parse(log.affectedRoles) 
          : log.affectedRoles || ["admin", "finance", "requester"];

        return { ...log, affectedRoles };
      });

      // Helper function to format text with proper HTML line breaks and lists
      const formatTextForEmail = (text: string): string => {
        if (!text) return '';
        
        // Replace line breaks with <br> tags
        let formatted = text.replace(/\n/g, '<br>');
        
        // Detect and convert bullet points to HTML lists
        const lines = text.split('\n');
        let inList = false;
        let html = '';
        
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          
          // Check if line starts with a bullet point (-, *, •, or numbered list)
          if (line.match(/^[-*•]\s+/) || line.match(/^\d+\.\s+/)) {
            if (!inList) {
              html += '<ul style="margin: 10px 0; padding-left: 20px;">';
              inList = true;
            }
            // Remove the bullet/number and add as list item
            const content = line.replace(/^[-*•]\s+/, '').replace(/^\d+\.\s+/, '');
            html += `<li style="margin: 5px 0;">${content}</li>`;
          } else {
            if (inList) {
              html += '</ul>';
              inList = false;
            }
            if (line) {
              html += line + '<br>';
            }
          }
        }
        
        if (inList) {
          html += '</ul>';
        }
        
        return html;
      };

      const emailHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <title>System Updates Summary</title>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 700px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
            .content { background: #f8f9fa; padding: 30px; border: 1px solid #e9ecef; }
            .footer { background: #6c757d; color: white; padding: 20px; text-align: center; border-radius: 0 0 8px 8px; font-size: 14px; }
            .changelog-item { background: white; margin: 20px 0; padding: 20px; border-radius: 8px; border-left: 4px solid #667eea; }
            .changelog-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
            .badge { display: inline-block; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: bold; margin: 2px; }
            .type-feature { background: #e3f2fd; color: #1976d2; }
            .type-improvement { background: #e8f5e8; color: #388e3c; }
            .type-bugfix { background: #fff3e0; color: #f57c00; }
            .type-security { background: #ffebee; color: #d32f2f; }
            .impact-high { background: #ffebee; color: #d32f2f; }
            .impact-medium { background: #fff8e1; color: #f57c00; }
            .impact-low { background: #e8f5e8; color: #388e3c; }
            .version { font-weight: bold; color: #667eea; }
            .date { color: #6c757d; font-size: 14px; }
            ul { margin: 10px 0; padding-left: 20px; }
            li { margin: 5px 0; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>📊 System Updates Summary</h1>
            <p>Recent changes and improvements to your Civcon Office system</p>
            <p>Generated on ${new Date().toLocaleDateString('en-GB')}</p>
          </div>
          
          <div class="content">
            <h2>Recent Updates (${changelogs.length} items)</h2>
            
            ${changelogs.map(log => {
              const getTypeLabel = (type: string) => {
                switch (type) {
                  case 'feature': return '🚀 New Feature';
                  case 'improvement': return '⚡ Improvement';
                  case 'bugfix': return '🐛 Bug Fix';
                  case 'security': return '🔒 Security Update';
                  default: return '📋 Update';
                }
              };

              return `
              <div class="changelog-item">
                <div class="changelog-header">
                  <h3>${log.title}</h3>
                  <div>
                    <span class="version">${log.version}</span>
                    <div class="date">${new Date(log.releaseDate).toLocaleDateString('en-GB')}</div>
                  </div>
                </div>
                
                <div style="margin-bottom: 15px;">
                  <span class="badge type-${log.type}">${getTypeLabel(log.type)}</span>
                  <span class="badge impact-${log.impact}">${log.impact.toUpperCase()} IMPACT</span>
                </div>
                
                <div style="margin: 15px 0;">
                  <strong>What's Changed:</strong><br>
                  ${formatTextForEmail(log.description)}
                </div>
                
                ${log.howToUse ? `
                <div style="background: #f1f3f4; padding: 15px; border-radius: 6px; margin: 15px 0;">
                  <strong>🚀 How to Use:</strong><br>
                  ${formatTextForEmail(log.howToUse)}
                </div>
                ` : ''}
                
                <p><strong>Affected Roles:</strong> ${log.affectedRoles.join(', ')}</p>
              </div>
              `;
            }).join('')}
          </div>
          
          <div class="footer">
            <p>All updates are now active in your Civcon Office system.</p>
            <p>Questions? Contact your system administrator.</p>
            <p>Civcon Office - Procurement Management System</p>
          </div>
        </body>
        </html>
      `;

      const emailText = `
Civcon Office - Recent System Updates Summary
Generated on ${new Date().toLocaleDateString('en-GB')}

Recent Updates (${changelogs.length} items):

${changelogs.map((log, index) => `
${index + 1}. ${log.title} (${log.version})
   Released: ${new Date(log.releaseDate).toLocaleDateString('en-GB')}
   Type: ${log.type.toUpperCase()} | Impact: ${log.impact.toUpperCase()}
   
   What's Changed:
   ${log.description}
   
   ${log.howToUse ? `How to Use:\n   ${log.howToUse}\n` : ''}
   
   Affected Roles: ${log.affectedRoles.join(', ')}
`).join('\n---\n')}

All updates are now active in your Civcon Office system.
      `;

      // Send emails to all users
      const emailPromises = allUsers.map(async (user) => {
        try {
          await sendEmail({
            to: user.email,
            subject: emailSubject,
            text: emailText,
            html: emailHtml,
            emailType: 'changelog_summary',
            createdBy: req.user.id
          });
          return { success: true, email: user.email };
        } catch (error) {
          console.error(`Failed to send changelog summary to ${user.email}:`, error);
          return { success: false, email: user.email, error: error instanceof Error ? error.message : String(error) };
        }
      });

      const results = await Promise.allSettled(emailPromises);
      const successes = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
      const failures = results.filter(r => r.status === 'rejected' || (r.status === 'fulfilled' && !r.value.success)).length;

      res.json({
        success: true,
        message: `Changelog summary emailed to ${successes} users`,
        details: {
          totalUsers: allUsers.length,
          successful: successes,
          failed: failures,
          changelogsIncluded: changelogs.length
        }
      });

    } catch (error) {
      console.error("Failed to email changelog summary:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to email changelog summary" });
    }
  });

  // Get pending changes route
  app.get('/api/change-logs/pending', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: "Only admin users can view pending changes" });
      }

      const pendingChanges = await db
        .select()
        .from(changeLogs)
        .where(eq(changeLogs.status, 'pending'))
        .limit(1);

      res.json(pendingChanges[0] || null);
    } catch (error) {
      console.error("Failed to fetch pending changes:", error);
      res.status(500).json({ message: "Failed to fetch pending changes" });
    }
  });

  // Training Matrix - Job Role routes
  app.get('/api/training/job-roles', isAuthenticated, requirePermission('training.view'), async (req: any, res) => {
    try {
      const jobRoles = await storage.getJobRoles();
      res.json(jobRoles);
    } catch (error) {
      console.error("Failed to fetch job roles:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to fetch job roles" });
    }
  });

  app.post('/api/training/job-roles', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can add job roles" });
      }

      const validatedData = insertJobRoleSchema.parse(req.body);
      const jobRole = await storage.createJobRole(validatedData);
      res.json(jobRole);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to create job role:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to create job role" });
    }
  });

  // Training Matrix - Employee routes
  app.get('/api/training/employees', isAuthenticated, requirePermission('training.view'), async (req: any, res) => {
    try {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
      const employees = await storage.getEmployees();
      res.json(employees);
    } catch (error) {
      console.error("Failed to fetch employees:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to fetch employees" });
    }
  });

  app.get('/api/training/employees/:id', isAuthenticated, requirePermission('training.view'), async (req, res) => {
    try {
      const employee = await storage.getEmployee(Number(req.params.id));
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      res.json(employee);
    } catch (error) {
      console.error("Failed to fetch employee:", error);
      res.status(500).json({ message: "Failed to fetch employee" });
    }
  });

  app.post('/api/training/employees', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can add employees" });
      }

      const validatedData = insertEmployeeSchema.parse(req.body);
      const employee = await storage.createEmployee(validatedData);
      res.json(employee);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to create employee:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to create employee" });
    }
  });

  app.put('/api/training/employees/:id', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can update employees" });
      }

      const validatedData = insertEmployeeSchema.partial().parse(req.body);
      const employee = await storage.updateEmployee(Number(req.params.id), validatedData);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      res.json(employee);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to update employee:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to update employee" });
    }
  });

  app.delete('/api/training/employees/:id', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can delete employees" });
      }

      await storage.deleteEmployee(Number(req.params.id));
      res.json({ message: "Employee deleted successfully" });
    } catch (error) {
      console.error("Failed to delete employee:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to delete employee" });
    }
  });

  app.post('/api/training/employees/:id/send-reminder', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.send_reminders'))) {
        return res.status(403).json({ message: "Only admin users can send reminders" });
      }

      const employeeId = Number(req.params.id);
      const employee = await storage.getEmployee(employeeId);
      
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }

      if (!employee.email) {
        return res.status(400).json({ message: "Employee has no email address on file" });
      }

      const certifications = await storage.getEmployeeCertifications(employeeId);
      const certTypes = await storage.getCertificationTypes();
      
      const certTypesMap = new Map(certTypes.map(ct => [ct.id, ct]));
      
      const certificationsWithTypes = certifications.map(cert => ({
        ...cert,
        certificationType: certTypesMap.get(cert.certificationTypeId)!
      }));
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const thirtyDaysFromNow = new Date(today);
      thirtyDaysFromNow.setDate(today.getDate() + 30);

      const expiredCerts = certificationsWithTypes.filter(cert => {
        const expiryDate = new Date(cert.expiryDate);
        expiryDate.setHours(0, 0, 0, 0);
        return expiryDate < today;
      });

      const expiringSoonCerts = certificationsWithTypes.filter(cert => {
        const expiryDate = new Date(cert.expiryDate);
        expiryDate.setHours(0, 0, 0, 0);
        return expiryDate >= today && expiryDate <= thirtyDaysFromNow;
      });

      const validCerts = certificationsWithTypes.filter(cert => {
        const expiryDate = new Date(cert.expiryDate);
        expiryDate.setHours(0, 0, 0, 0);
        return expiryDate > thirtyDaysFromNow;
      });

      let emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #1e40af;">Certification Status Reminder</h2>
          <p>Hi ${employee.firstName},</p>
          <p>This is a reminder about your certification status:</p>
      `;

      if (expiredCerts.length > 0) {
        emailHtml += `
          <div style="background-color: #fee2e2; border-left: 4px solid #dc2626; padding: 12px; margin: 16px 0;">
            <h3 style="color: #dc2626; margin-top: 0;">⚠️ Expired Certifications (${expiredCerts.length})</h3>
            <ul style="margin: 8px 0;">
              ${expiredCerts.map(cert => `
                <li><strong>${cert.certificationType.name}</strong> - Expired on ${cert.expiryDate}</li>
              `).join('')}
            </ul>
            <p style="color: #991b1b; margin-bottom: 0;"><strong>Action Required:</strong> Please renew these certifications as soon as possible.</p>
          </div>
        `;
      }

      if (expiringSoonCerts.length > 0) {
        emailHtml += `
          <div style="background-color: #fed7aa; border-left: 4px solid #ea580c; padding: 12px; margin: 16px 0;">
            <h3 style="color: #ea580c; margin-top: 0;">⏰ Expiring Soon (${expiringSoonCerts.length})</h3>
            <ul style="margin: 8px 0;">
              ${expiringSoonCerts.map(cert => `
                <li><strong>${cert.certificationType.name}</strong> - Expires on ${cert.expiryDate}</li>
              `).join('')}
            </ul>
            <p style="color: #c2410c; margin-bottom: 0;"><strong>Action Recommended:</strong> Plan to renew these certifications within the next 30 days.</p>
          </div>
        `;
      }

      if (validCerts.length > 0) {
        emailHtml += `
          <div style="background-color: #d1fae5; border-left: 4px solid #10b981; padding: 12px; margin: 16px 0;">
            <h3 style="color: #10b981; margin-top: 0;">✓ Valid Certifications (${validCerts.length})</h3>
            <ul style="margin: 8px 0;">
              ${validCerts.map(cert => `
                <li><strong>${cert.certificationType.name}</strong> - Expires on ${cert.expiryDate}</li>
              `).join('')}
            </ul>
          </div>
        `;
      }

      if (certifications.length === 0) {
        emailHtml += `
          <div style="background-color: #f3f4f6; border-left: 4px solid #6b7280; padding: 12px; margin: 16px 0;">
            <p style="color: #374151; margin: 0;">No certifications on record. Please contact your supervisor if you believe this is an error.</p>
          </div>
        `;
      }

      emailHtml += `
          <p style="margin-top: 24px;">If you have any questions or need assistance with certification renewal, please contact your supervisor.</p>
          <p style="color: #6b7280; font-size: 12px; margin-top: 32px; border-top: 1px solid #e5e7eb; padding-top: 16px;">
            This is an automated message from the Civcon Office Training Matrix system.
          </p>
        </div>
      `;

      await sendEmail({
        to: employee.email,
        cc: 'adam@civcon.com,alex.jones@civcon.com',
        subject: `Certification Status Reminder - ${employee.firstName} ${employee.lastName}`,
        html: emailHtml,
        text: `Hi ${employee.firstName}, this is a reminder about your certification status. Please check your email for details.`,
        emailType: 'certification_reminder',
        entityId: employeeId,
        createdBy: req.user.email
      });

      res.json({ message: "Reminder email sent successfully" });
    } catch (error) {
      console.error("Failed to send reminder:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to send reminder" });
    }
  });

  // Training Matrix - Certification Type routes
  app.get('/api/training/certification-types', isAuthenticated, requirePermission('training.view'), async (req: any, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const certTypes = await storage.getCertificationTypes();
      res.json(certTypes);
    } catch (error) {
      console.error("Failed to fetch certification types:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to fetch certification types" });
    }
  });

  app.post('/api/training/certification-types', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can add certification types" });
      }

      const validatedData = insertCertificationTypeSchema.parse(req.body);
      const certType = await storage.createCertificationType(validatedData);
      res.json(certType);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to create certification type:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to create certification type" });
    }
  });

  app.post('/api/training/certification-types/find-or-create', isAuthenticated, requirePermission('training.manage'), async (req: any, res) => {
    try {
      const { scheme, category, variant, name, validityPeriodMonths, description } = req.body;

      // Find existing certification type with matching scheme, category, and variant
      const existingType = await storage.findCertificationTypeByHierarchy(
        scheme,
        category,
        variant || null
      );

      if (existingType) {
        return res.json(existingType);
      }

      // Create new certification type
      const validatedData = insertCertificationTypeSchema.parse({
        scheme,
        category,
        variant: variant || null,
        name,
        validityPeriodMonths: validityPeriodMonths || null,
        description: description || null,
        isRequired: false,
        sortOrder: 0
      });

      const certType = await storage.createCertificationType(validatedData);
      res.json(certType);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to find or create certification type:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to find or create certification type" });
    }
  });

  app.put('/api/training/certification-types/:id', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can update certification types" });
      }

      const validatedData = insertCertificationTypeSchema.partial().parse(req.body);
      const certType = await storage.updateCertificationType(Number(req.params.id), validatedData);
      if (!certType) {
        return res.status(404).json({ message: "Certification type not found" });
      }
      res.json(certType);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to update certification type:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to update certification type" });
    }
  });

  app.delete('/api/training/certification-types/:id', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can delete certification types" });
      }

      await storage.deleteCertificationType(Number(req.params.id));
      res.json({ message: "Certification type deleted successfully" });
    } catch (error) {
      console.error("Failed to delete certification type:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to delete certification type" });
    }
  });

  app.get('/api/training/certification-types/:id/employees', isAuthenticated, requirePermission('training.view'), async (req, res) => {
    try {
      const certificationTypeId = Number(req.params.id);
      if (isNaN(certificationTypeId)) {
        return res.status(400).json({ message: "Invalid certification type ID" });
      }
      
      const certifications = await storage.getCertificationsByType(certificationTypeId);
      
      // Log if any certifications are missing employee data
      const missingEmployees = certifications.filter(cert => !cert.employee);
      if (missingEmployees.length > 0) {
        console.warn(`Found ${missingEmployees.length} certifications without employee data for certification type ${certificationTypeId}`);
      }
      
      res.json(certifications);
    } catch (error) {
      console.error("Failed to fetch employees with certification:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to fetch employees with certification" });
    }
  });

  // Training Matrix - Employee Certification routes
  app.get('/api/training/certifications', isAuthenticated, requirePermission('training.view'), async (req: any, res) => {
    try {
      const certifications = await storage.getAllEmployeeCertifications();
      res.json(certifications);
    } catch (error) {
      console.error("Failed to fetch certifications:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to fetch certifications" });
    }
  });

  app.get('/api/training/employees/:id/certifications', isAuthenticated, requirePermission('training.view'), async (req, res) => {
    try {
      const certifications = await storage.getEmployeeCertifications(Number(req.params.id));
      res.json(certifications);
    } catch (error) {
      console.error("Failed to fetch employee certifications:", error);
      res.status(500).json({ message: "Failed to fetch employee certifications" });
    }
  });

  app.post('/api/training/certifications', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can add certifications" });
      }

      const validatedData = insertEmployeeCertificationSchema.parse(req.body);
      const certification = await storage.createEmployeeCertification(validatedData);
      res.json(certification);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to create certification:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to create certification" });
    }
  });

  app.put('/api/training/certifications/:id', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can update certifications" });
      }

      const validatedData = insertEmployeeCertificationSchema.partial().parse(req.body);
      const certification = await storage.updateEmployeeCertification(Number(req.params.id), validatedData);
      if (!certification) {
        return res.status(404).json({ message: "Certification not found" });
      }
      res.json(certification);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to update certification:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to update certification" });
    }
  });

  app.delete('/api/training/certifications/:id', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can delete certifications" });
      }

      await storage.deleteEmployeeCertification(Number(req.params.id));
      res.json({ message: "Certification deleted successfully" });
    } catch (error) {
      console.error("Failed to delete certification:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to delete certification" });
    }
  });

  // Training Matrix - bulk import of operatives' cards/tickets from CSV or Excel.
  // dryRun=true returns the preview; dryRun=false applies it in one transaction.
  app.post('/api/training/import', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "You don't have permission to import certifications" });
      }

      const request = trainingImportRequestSchema.parse(req.body);
      const summary = await runTrainingImport(db, request, format(new Date(), 'yyyy-MM-dd'));
      res.json(summary);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to import certifications:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to import certifications" });
    }
  });

  // Dashboard stats route
  app.get('/api/dashboard/stats', isAuthenticated, requirePermission('dashboard.view'), createCacheMiddleware({ maxAge: 120 }), async (req: any, res) => {
    try {
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      const monthStart = format(new Date(currentYear, currentMonth, 1), 'yyyy-MM-dd');
      const monthEnd = format(new Date(currentYear, currentMonth + 1, 0), 'yyyy-MM-dd');
      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
      const today = format(now, 'yyyy-MM-dd');
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
      const thirtyDaysStr = format(thirtyDaysFromNow, 'yyyy-MM-dd');
      const companyId = currentCompanyId();

      const [
        countsResult,
        monthlySpendResult,
        agingReqsResult,
        expiringCertsResult,
        awaitingPOResult,
        worksTypeResult
      ] = await Promise.all([
        db.execute(sql`
          SELECT
            (SELECT COUNT(*) FROM user_companies WHERE company_id = ${companyId}) as total_users,
            (SELECT COUNT(*) FROM projects WHERE status = 'active' AND company_id = ${companyId}) as total_projects,
            (SELECT COUNT(*) FROM suppliers WHERE company_id = ${companyId}) as total_suppliers,
            (SELECT COUNT(*) FROM requisitions WHERE company_id = ${companyId}) as total_requisitions,
            (SELECT COUNT(*) FROM requisitions WHERE status = 'pending' AND company_id = ${companyId}) as pending_requisitions,
            (SELECT COUNT(*) FROM requisitions WHERE status = 'approved' AND company_id = ${companyId}) as approved_requisitions,
            (SELECT COUNT(*) FROM purchase_orders WHERE company_id = ${companyId}) as total_purchase_orders
        `),
        db.execute(sql`
          SELECT COALESCE(SUM(CAST(total_amount AS NUMERIC)), 0) as monthly_spend
          FROM purchase_orders
          WHERE company_id = ${companyId} AND issue_date >= ${monthStart} AND issue_date <= ${monthEnd}
        `),
        db.execute(sql`
          SELECT r.id, r.requisition_number, r.total_amount, r.created_at,
                 p.name as project_name, s.name as supplier_name
          FROM requisitions r
          LEFT JOIN projects p ON r.project_id = p.id
          LEFT JOIN suppliers s ON r.supplier_id = s.id
          WHERE r.company_id = ${companyId} AND r.status = 'pending' AND r.created_at < ${threeDaysAgo.toISOString()}
          ORDER BY r.created_at ASC
          LIMIT 5
        `),
        db.execute(sql`
          SELECT ec.id, ec.expiry_date,
                 e.first_name as employee_first_name, e.last_name as employee_last_name,
                 ct.name as certification_name
          FROM employee_certifications ec
          JOIN employees e ON ec.employee_id = e.id
          JOIN certification_types ct ON ec.certification_type_id = ct.id
          WHERE e.status = 'active'
            AND e.company_id = ${companyId}
            AND ec.expiry_date >= ${today}
            AND ec.expiry_date <= ${thirtyDaysStr}
          ORDER BY ec.expiry_date ASC
          LIMIT 5
        `),
        db.execute(sql`
          SELECT r.id, r.requisition_number, r.total_amount, r.updated_at,
                 p.name as project_name, s.name as supplier_name
          FROM requisitions r
          LEFT JOIN projects p ON r.project_id = p.id
          LEFT JOIN suppliers s ON r.supplier_id = s.id
          WHERE r.company_id = ${companyId} AND r.status = 'financial_controller_approved'
          ORDER BY r.updated_at ASC
          LIMIT 5
        `),
        db.execute(sql`
          SELECT
            COUNT(*) as total_active,
            COALESCE(SUM(CASE WHEN works_type = 'normal_works' THEN 1 ELSE 0 END), 0) as normal_works_count,
            COALESCE(SUM(CASE WHEN works_type = 'ce' THEN 1 ELSE 0 END), 0) as ce_count,
            COALESCE(SUM(CASE WHEN works_type = 'normal_works' THEN CAST(total_amount AS NUMERIC) ELSE 0 END), 0) as normal_works_amount,
            COALESCE(SUM(CASE WHEN works_type = 'ce' THEN CAST(total_amount AS NUMERIC) ELSE 0 END), 0) as ce_amount
          FROM requisitions
          WHERE company_id = ${companyId} AND status NOT IN ('cancelled', 'rejected')
        `)
      ]);

      const counts = countsResult.rows[0] as any;

      const agingRequisitions = (agingReqsResult.rows as any[]).map(r => {
        const daysAging = r.created_at ? Math.floor((Date.now() - new Date(r.created_at).getTime()) / (1000 * 60 * 60 * 24)) : 0;
        return {
          id: r.id,
          requisitionNumber: r.requisition_number,
          projectName: r.project_name || 'Unknown',
          supplierName: r.supplier_name || 'Unknown',
          totalAmount: r.total_amount,
          createdAt: r.created_at,
          daysAging
        };
      }).sort((a: any, b: any) => b.daysAging - a.daysAging);

      const expiringCertifications = (expiringCertsResult.rows as any[]).map(c => {
        const daysUntilExpiry = Math.ceil((new Date(c.expiry_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
        return {
          id: c.id,
          employeeName: `${c.employee_first_name} ${c.employee_last_name}`,
          certificationName: c.certification_name || 'Unknown',
          expiryDate: c.expiry_date,
          daysUntilExpiry,
          status: daysUntilExpiry <= 7 ? 'critical' : daysUntilExpiry <= 14 ? 'warning' : 'upcoming'
        };
      });

      const requisitionsAwaitingPO = (awaitingPOResult.rows as any[]).map(r => {
        const daysSinceApproval = r.updated_at ? Math.floor((Date.now() - new Date(r.updated_at).getTime()) / (1000 * 60 * 60 * 24)) : 0;
        return {
          id: r.id,
          requisitionNumber: r.requisition_number,
          supplierName: r.supplier_name || 'Unknown',
          projectName: r.project_name || 'Unknown',
          totalAmount: r.total_amount,
          approvedDate: r.updated_at,
          daysSinceApproval
        };
      }).sort((a: any, b: any) => b.daysSinceApproval - a.daysSinceApproval);

      const worksTypeRow = worksTypeResult.rows[0] as any;
      const normalWorksCount = Number(worksTypeRow?.normal_works_count || 0);
      const ceCount = Number(worksTypeRow?.ce_count || 0);
      const totalActive = Number(worksTypeRow?.total_active || 0);
      const worksTypeBreakdown = {
        normalWorksCount,
        ceCount,
        naCount: totalActive - normalWorksCount - ceCount,
        normalWorksAmount: Number(worksTypeRow?.normal_works_amount || 0),
        ceAmount: Number(worksTypeRow?.ce_amount || 0),
      };

      const stats = {
        totalUsers: Number(counts.total_users),
        totalProjects: Number(counts.total_projects),
        totalSuppliers: Number(counts.total_suppliers),
        totalRequisitions: Number(counts.total_requisitions),
        pendingRequisitions: Number(counts.pending_requisitions),
        approvedRequisitions: Number(counts.approved_requisitions),
        totalPurchaseOrders: Number(counts.total_purchase_orders),
        monthlySpend: Number((monthlySpendResult.rows[0] as any).monthly_spend),
        agingRequisitions,
        expiringCertifications,
        requisitionsAwaitingPO,
        worksTypeBreakdown
      };

      res.json(stats);
    } catch (error) {
      console.error("Error fetching dashboard stats:", error);
      res.status(500).json({ message: "Failed to fetch dashboard stats" });
    }
  });

  // Dashboard top projects by spend
  app.get('/api/dashboard/top-projects', isAuthenticated, requirePermission('dashboard.view'), async (_req, res) => {
    try {
      const data = await storage.getTopProjectsBySpend(5);
      res.json(data);
    } catch (error) {
      console.error('Error fetching top projects by spend:', error);
      res.status(500).json({ message: 'Failed to fetch top projects' });
    }
  });

  // Reports routes
  app.get('/api/reports/project-expenditures', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getProjectExpenditures();
      res.json(data);
    } catch (error) {
      console.error("Error fetching project expenditures:", error);
      res.status(500).json({ message: "Failed to fetch project expenditures" });
    }
  });

  app.get('/api/reports/requisition-status', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getRequisitionsByStatus();
      res.json(data);
    } catch (error) {
      console.error("Error fetching requisition status data:", error);
      res.status(500).json({ message: "Failed to fetch requisition status data" });
    }
  });

  app.get('/api/reports/top-suppliers', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getTopSuppliers(5);
      res.json(data);
    } catch (error) {
      console.error("Error fetching top suppliers:", error);
      res.status(500).json({ message: "Failed to fetch top suppliers" });
    }
  });

  app.get('/api/reports/monthly-trend', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getMonthlyPurchaseTrend();
      res.json(data);
    } catch (error) {
      console.error("Error fetching monthly trend:", error);
      res.status(500).json({ message: "Failed to fetch monthly trend" });
    }
  });
  
  app.get('/api/reports/user-expenditures', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getUserExpenditures();
      res.json(data);
    } catch (error) {
      console.error("Error fetching user expenditures:", error);
      res.status(500).json({ message: "Failed to fetch user expenditures" });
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

  app.get('/api/email-logs', isAuthenticated, async (req: any, res) => {
    try {
      // Only admin can view all email logs
      if (!(await can(req.user, 'email_logs.view'))) {
        return res.status(403).json({ message: "Unauthorized access" });
      }
      
      const emailLogs = await storage.getAllEmailLogs();
      res.json(emailLogs);
    } catch (error) {
      console.error("Error fetching all email logs:", error);
      res.status(500).json({ message: "Failed to fetch email logs" });
    }
  });

  // Email queue management endpoints
  
  // Get queue statistics
  app.get('/api/email-queue/stats', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'email_queue.view'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { emailQueueService } = await import('./emailQueue');
      const stats = await emailQueueService.getQueueStats();
      res.json(stats);
    } catch (error) {
      console.error("Error getting queue stats:", error);
      res.status(500).json({ message: "Failed to get queue stats" });
    }
  });

  // Get email queue items
  app.get('/api/email-queue', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'email_queue.view'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const limit = parseInt(req.query.limit as string) || 100;
      const status = req.query.status as string;
      const emailType = req.query.emailType as string;
      
      const queueItems = await storage.getEmailQueueItems({ limit, status, emailType });
      res.json(queueItems);
    } catch (error) {
      console.error("Error getting email queue:", error);
      res.status(500).json({ message: "Failed to get email queue" });
    }
  });

  // Retry a failed email
  app.post('/api/email-queue/:id/retry', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'email_queue.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid queue ID" });
      }
      
      const { emailQueueService } = await import('./emailQueue');
      const result = await emailQueueService.retryEmail(id);
      
      if (result.success) {
        res.json({ message: "Email scheduled for retry", queueId: id });
      } else {
        res.status(400).json({ message: result.error });
      }
    } catch (error) {
      console.error("Error retrying email:", error);
      res.status(500).json({ message: "Failed to retry email" });
    }
  });

  // Delete individual email from queue
  app.delete('/api/email-queue/:id', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'email_queue.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid queue ID" });
      }
      
      const success = await storage.deleteEmailQueueItem(id);
      
      if (success) {
        console.log(`Email queue item ${id} deleted successfully`);
        
        // Broadcast the deletion to all connected clients
        if ((global as any).broadcast) {
          (global as any).broadcast({
            type: 'email_queue_deleted',
            queueId: id
          });
        }
        
        res.json({ message: "Email removed from queue successfully", success: true });
      } else {
        res.status(404).json({ message: "Email not found in queue" });
      }
    } catch (error) {
      console.error("Error deleting email from queue:", error);
      res.status(500).json({ message: "Failed to delete email from queue" });
    }
  });

  // Manual queue processing trigger
  app.post('/api/email-queue/process', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'email_queue.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { emailQueueService } = await import('./emailQueue');
      // Trigger immediate processing (processQueue is internal; invoke via dynamic access)
      setImmediate(() => (emailQueueService as any).processQueue());
      
      res.json({ message: "Manual queue processing triggered" });
    } catch (error) {
      console.error("Error triggering queue processing:", error);
      res.status(500).json({ message: "Failed to trigger queue processing" });
    }
  });

  // Manual cleanup of sent emails from queue
  app.post('/api/email-queue/cleanup', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'email_queue.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { emailQueueService } = await import('./emailQueue');
      const result = await emailQueueService.cleanupSentEmailsManually();
      
      res.json({ 
        success: true, 
        message: `Cleaned up ${result.cleaned} sent emails from queue`,
        cleaned: result.cleaned
      });
    } catch (error) {
      console.error("Manual queue cleanup failed:", error);
      res.status(500).json({ 
        message: "Failed to cleanup queue" 
      });
    }
  });

  // Admin-only migration endpoint for depot assignments
  app.post('/api/admin/migrate-depot-assignments', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'system.maintenance'))) {
        return res.status(403).json({ message: "Admin access required" });
      }
      
      const { migrateDepotAssignments } = await import('./migrateDepotAssignments');
      const result = await migrateDepotAssignments();
      
      res.json(result);
    } catch (error) {
      console.error("Depot assignment migration failed:", error);
      res.status(500).json({ 
        message: "Failed to run depot assignment migration" 
      });
    }
  });

  // Get email logs by type
  app.get('/api/email-logs/type/:type', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'email_logs.view'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { type } = req.params;
      const limit = parseInt(req.query.limit as string) || 50;
      const logs = await storage.getEmailLogsByType(type, limit);
      res.json(logs);
    } catch (error) {
      console.error("Error getting email logs by type:", error);
      res.status(500).json({ message: "Failed to get email logs" });
    }
  });

  // Get email logs for a specific entity
  app.get('/api/email-logs/:type/:entityId', isAuthenticated, async (req: any, res) => {
    try {
      const { type, entityId } = req.params;
      const entityIdNum = parseInt(entityId);
      if (isNaN(entityIdNum)) {
        return res.status(400).json({ message: "Invalid entity ID" });
      }
      
      const logs = await storage.getEmailLogsByEntity(type, entityIdNum);
      res.json(logs);
    } catch (error) {
      console.error("Error getting email logs for entity:", error);
      res.status(500).json({ message: "Failed to get email logs" });
    }
  });



  // Password reset is handled in auth.ts (admin-only)

  // Error logging routes
  app.get('/api/error-logs', isAuthenticated, async (req: any, res) => {
    try {
      // Only admin users can view error logs
      if (!(await can(req.user, 'error_logs.view'))) {
        await ErrorLogger.logError('Unauthorized access to error logs', 
          req.user?.id, req.user?.email, req.originalUrl, { 
          endpoint: req.path, method: req.method, statusCode: 403 
        });
        return res.status(403).json({ message: "Only admin users can view error logs" });
      }

      const limit = parseInt(req.query.limit as string) || 100;
      const errorLogs = await storage.getErrorLogs(limit);
      res.json(errorLogs);
    } catch (error) {
      console.error("Error fetching error logs:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to fetch error logs" });
    }
  });

  // Delete all error logs
  app.delete('/api/error-logs', isAuthenticated, async (req: any, res) => {
    try {
      // Only admin users can clear error logs
      if (!(await can(req.user, 'error_logs.delete'))) {
        await ErrorLogger.logError('Unauthorized attempt to clear error logs', 
          req.user?.id, req.user?.email, req.originalUrl, { 
          endpoint: req.path, method: req.method, statusCode: 403 
        });
        return res.status(403).json({ message: "Only admin users can clear error logs" });
      }

      await storage.clearErrorLogs();
      res.json({ message: "All error logs cleared successfully" });
    } catch (error) {
      console.error("Error clearing error logs:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to clear error logs" });
    }
  });

  // Delete specific error log
  app.delete('/api/error-logs/:id', isAuthenticated, async (req: any, res) => {
    try {
      // Only admin users can delete error logs
      if (!(await can(req.user, 'error_logs.delete'))) {
        await ErrorLogger.logError('Unauthorized attempt to delete error log', 
          req.user?.id, req.user?.email, req.originalUrl, { 
          endpoint: req.path, method: req.method, statusCode: 403 
        });
        return res.status(403).json({ message: "Only admin users can delete error logs" });
      }

      const logId = parseInt(req.params.id);
      if (isNaN(logId)) {
        return res.status(400).json({ message: "Invalid log ID" });
      }

      const deleted = await storage.deleteErrorLog(logId);
      if (deleted) {
        res.json({ message: "Error log deleted successfully" });
      } else {
        res.status(404).json({ message: "Error log not found" });
      }
    } catch (error) {
      console.error("Error deleting error log:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to delete error log" });
    }
  });

  // Per-user rate limit: max 20 error logs per minute to prevent DB spam
  const errorLogCounts = new Map<string, { count: number; resetAt: number }>();
  app.post('/api/error-logs', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user?.id?.toString() || 'anon';
      const now = Date.now();
      const bucket = errorLogCounts.get(userId);
      if (bucket && now < bucket.resetAt) {
        if (bucket.count >= 20) {
          return res.status(429).json({ message: "Rate limit exceeded" });
        }
        bucket.count++;
      } else {
        errorLogCounts.set(userId, { count: 1, resetAt: now + 60_000 });
      }

      const errorLogData = req.body;
      const userEmail = req.user?.email || null;
      const errorLog = await storage.createErrorLog({ ...errorLogData, userId: req.user?.id || null, userEmail });
      res.json(errorLog);
    } catch (error) {
      console.error("Error creating error log:", error);
      res.status(500).json({ message: "Failed to create error log" });
    }
  });

  app.delete('/api/error-logs', isAuthenticated, async (req: any, res) => {
    try {
      // Only admin users can clear error logs
      if (!(await can(req.user, 'error_logs.delete'))) {
        return res.status(403).json({ message: "Only admin users can clear error logs" });
      }

      await storage.clearErrorLogs();
      res.json({ message: "Error logs cleared successfully" });
    } catch (error) {
      console.error("Error clearing error logs:", error);
      res.status(500).json({ message: "Failed to clear error logs" });
    }
  });

  // System Logs routes - for tracking user activity
  app.get('/api/system-logs', isAuthenticated, async (req: any, res) => {
    try {
      // Only admin and finance users can view system logs
      if (!(await can(req.user, 'system_logs.view'))) {
        return res.status(403).json({ message: "Only admin and finance users can view system logs" });
      }

      const { limit, offset, userId, action, entityType, startDate, endDate } = req.query;
      
      const options: any = {};
      if (limit) options.limit = parseInt(limit as string);
      if (offset) options.offset = parseInt(offset as string);
      if (userId) options.userId = userId as string;
      if (action) options.action = action as string;
      if (entityType) options.entityType = entityType as string;
      if (startDate) options.startDate = new Date(startDate as string);
      if (endDate) options.endDate = new Date(endDate as string);

      const result = await storage.getSystemLogs(options);
      res.json(result);
    } catch (error) {
      console.error("Error fetching system logs:", error);
      res.status(500).json({ message: "Failed to fetch system logs" });
    }
  });

  // Emergency PO routes
  app.get('/api/emergency-pos', isAuthenticated, requireAnyPermission('emergency.create', 'emergency.view_all'), async (req: any, res) => {
    try {
      const emergencyPos = await storage.getEmergencyPos();
      res.json(emergencyPos);
    } catch (error) {
      console.error("Error fetching emergency POs:", error);
      res.status(500).json({ message: "Failed to fetch emergency POs" });
    }
  });

  app.get('/api/emergency-pos/awaiting-reconciliation', isAuthenticated, async (req: any, res) => {
    try {
      // Only finance or admin can see reconciliation list
      if (!(await can(req.user, 'emergency.view_all'))) {
        return res.status(403).json({ message: "Unauthorized to view reconciliation list" });
      }
      const emergencyPos = await storage.getEmergencyPosAwaitingReconciliation();
      res.json(emergencyPos);
    } catch (error) {
      console.error("Error fetching emergency POs awaiting reconciliation:", error);
      res.status(500).json({ message: "Failed to fetch emergency POs" });
    }
  });

  app.get('/api/emergency-pos/quota', isAuthenticated, requirePermission('emergency.create'), async (req: any, res) => {
    try {
      const userId = req.user.id;
      const user = await storage.getUser(userId);
      const usedThisWeek = await storage.getUserEmergencyPoCountThisWeek(userId);
      const limit = user?.emergencyLimit || 3;
      
      res.json({
        used: usedThisWeek,
        limit: limit,
        remaining: Math.max(0, limit - usedThisWeek),
        canCreate: usedThisWeek < limit
      });
    } catch (error) {
      console.error("Error fetching emergency PO quota:", error);
      res.status(500).json({ message: "Failed to fetch quota" });
    }
  });

  app.get('/api/emergency-pos/weekly-usage', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'emergency.view_all'))) {
        return res.status(403).json({ message: "Unauthorized to view all users' usage" });
      }
      
      const allUsers = await storage.getCompanyUsers();
      const usageCounts = await storage.getAllUsersEmergencyPoCountsThisWeek();
      
      const usageByUser = usageCounts.reduce((acc, item) => {
        acc[item.userId] = item.count;
        return acc;
      }, {} as Record<string, number>);
      
      const usersWithUsage = allUsers.map(user => ({
        userId: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        emergencyLimit: user.emergencyLimit || 3,
        usedThisWeek: usageByUser[user.id] || 0,
        remaining: Math.max(0, (user.emergencyLimit || 3) - (usageByUser[user.id] || 0))
      }));
      
      res.json(usersWithUsage);
    } catch (error) {
      console.error("Error fetching emergency PO weekly usage:", error);
      res.status(500).json({ message: "Failed to fetch weekly usage" });
    }
  });

  app.get('/api/emergency-pos/:id', isAuthenticated, requireAnyPermission('emergency.create', 'emergency.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid emergency PO ID" });
      }
      
      const emergencyPo = await storage.getEmergencyPo(id);
      if (!emergencyPo) {
        return res.status(404).json({ message: "Emergency PO not found" });
      }
      res.json(emergencyPo);
    } catch (error) {
      console.error("Error fetching emergency PO:", error);
      res.status(500).json({ message: "Failed to fetch emergency PO" });
    }
  });

  app.post('/api/emergency-pos', isAuthenticated, requirePermission('emergency.create'), async (req: any, res) => {
    try {
      const userId = req.user.id;
      const { projectId, supplierId, supplierDepotId, plantAsset, breakdownDescription, estimatedCost, confirmationChecked } = req.body;

      // Cheap validation first: reject bad input without touching the database.
      if (!projectId || !supplierId || !plantAsset || !breakdownDescription || !estimatedCost) {
        return res.status(400).json({ message: "Missing required fields" });
      }

      if (!confirmationChecked) {
        return res.status(400).json({ message: "You must confirm the breakdown statement" });
      }

      // Validate cost: must be a positive number and not exceed the emergency PO cap (£25,000)
      const costValue = parseFloat(estimatedCost);
      if (isNaN(costValue) || costValue <= 0) {
        return res.status(400).json({ message: "Estimated cost must be a positive number" });
      }
      const EMERGENCY_PO_MAX_COST = 25000;
      if (costValue > EMERGENCY_PO_MAX_COST) {
        return res.status(400).json({
          message: `Estimated cost cannot exceed £${EMERGENCY_PO_MAX_COST.toLocaleString()} for an emergency PO. Please contact HQ for authorisation.`
        });
      }

      // The four lookups are independent, so run them together (one round-trip instead of four).
      const [user, usedThisWeek, project, supplier] = await Promise.all([
        storage.getUser(userId),
        storage.getUserEmergencyPoCountThisWeek(userId),
        storage.getProject(projectId),
        storage.getSupplier(supplierId),
      ]);

      // Check quota
      const limit = user?.emergencyLimit || 3;
      if (usedThisWeek >= limit) {
        return res.status(403).json({
          message: "Weekly Emergency Limit Reached. Call HQ.",
          code: "QUOTA_EXCEEDED"
        });
      }

      // Server-side validation: supplier must have Plant Maintenance category
      if (!supplier) {
        return res.status(400).json({ message: "Supplier not found" });
      }
      if (!supplier.categories?.includes('Plant Maintenance')) {
        return res.status(400).json({ message: "Supplier must have 'Plant Maintenance' category for emergency POs" });
      }
      const createdByName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'Unknown';

      const emergencyPo = await storage.createEmergencyPo({
        projectId,
        supplierId,
        supplierDepotId: supplierDepotId || null,
        createdById: userId,
        createdByName,
        plantAsset,
        breakdownDescription,
        estimatedCost: String(estimatedCost),
        confirmationChecked: true,
        status: 'issued'
      });

      // Respond straight away; logging, notifications, the supplier email and the broadcast
      // run in the background so the user is never waiting on SMTP.
      res.status(201).json(emergencyPo);

      void (async () => {
        // Log the emergency PO creation to system logs
        try {
          await storage.createSystemLog({
            userId: userId,
            userName: createdByName,
            userEmail: user?.email,
            action: 'emergency_po_created',
            entityType: 'emergency_po',
            entityId: emergencyPo.id,
            entityNumber: emergencyPo.epoNumber,
            details: {
              projectName: project?.name,
              supplierName: supplier?.name,
              plantAsset,
              breakdownDescription,
              estimatedCost
            },
            ipAddress: req.ip || 'unknown',
            userAgent: req.headers['user-agent'] || undefined
          });
        } catch (logError) {
          console.error("Error logging emergency PO creation:", logError);
        }

        // Create notification for all finance users
        try {
          const financeUsers = await storage.getUsersByRole('finance');
          const adminUsers = await storage.getUsersByRole('admin');
          const allFinanceUsers = [...financeUsers, ...adminUsers];

          await Promise.all(allFinanceUsers.map((financeUser) =>
            storage.createNotification({
              userId: financeUser.id,
              type: 'emergency_po_created',
              title: 'Emergency PO Created',
              message: `${createdByName} created emergency PO ${emergencyPo.epoNumber} for ${plantAsset} at ${project?.name || 'Unknown Project'}. Estimated cost: £${parseFloat(estimatedCost).toFixed(2)}`,
              actionUrl: `/orders?tab=emergency&id=${emergencyPo.id}`,
              isRead: false
            })
          ));
        } catch (notifError) {
          console.error("Error creating notifications for finance:", notifError);
        }

        // Send email to supplier
        if (supplier?.email) {
          try {
            const { emailQueueService } = await import('./emailQueue');
            await emailQueueService.sendEmailImmediately({
              to: supplier.email,
              emailType: 'emergency_po',
              entityId: emergencyPo.id,
              createdBy: req.user.id,
              subject: `URGENT: Emergency Breakdown PO ${emergencyPo.epoNumber} - Civcon Civils`,
              text: `URGENT: Emergency Breakdown PO ${emergencyPo.epoNumber}. Site/Project: ${project?.name || 'Unknown'} (${project?.contractNumber || 'N/A'}). Plant/Asset: ${plantAsset}. Description: ${breakdownDescription}. Not-To-Exceed: £${parseFloat(estimatedCost).toFixed(2)}. Requested By: ${createdByName}. Please respond immediately and proceed with repairs. Quote this PO number on all correspondence and invoices.`,
              html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                  <div style="background-color: #dc2626; color: white; padding: 20px; text-align: center;">
                    <h1 style="margin: 0;">⚠️ EMERGENCY BREAKDOWN ORDER</h1>
                  </div>
                
                  <div style="padding: 20px; background-color: #f9fafb; border: 1px solid #e5e7eb;">
                    <p style="font-size: 16px;"><strong>Emergency PO Number:</strong> ${emergencyPo.epoNumber}</p>
                  
                    <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                      <tr>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Site/Project:</strong></td>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${project?.name || 'Unknown'} (${project?.contractNumber || 'N/A'})</td>
                      </tr>
                      <tr>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Plant/Asset:</strong></td>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${htmlEscape(plantAsset)}</td>
                      </tr>
                      <tr>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Description:</strong></td>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${htmlEscape(breakdownDescription)}</td>
                      </tr>
                      <tr>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Not-To-Exceed:</strong></td>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white; font-weight: bold; color: #dc2626;">£${parseFloat(estimatedCost).toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Requested By:</strong></td>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${createdByName}</td>
                      </tr>
                      <tr>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Date/Time:</strong></td>
                        <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' })}</td>
                      </tr>
                    </table>
                  
                    <div style="background-color: #fef3c7; border: 1px solid #f59e0b; padding: 15px; border-radius: 5px; margin: 20px 0;">
                      <p style="margin: 0; color: #92400e;"><strong>⚡ URGENT:</strong> This is an emergency breakdown order. Please respond immediately and proceed with repairs.</p>
                    </div>
                  
                    <p style="color: #6b7280; font-size: 14px;">Please quote this PO number on all correspondence and invoices.</p>
                  </div>
                
                  <div style="padding: 15px; background-color: #1f2937; color: white; text-align: center; font-size: 12px;">
                    <p style="margin: 0;">Civcon Civils Ltd - Procurement System</p>
                  </div>
                </div>
              `
            });
            console.log(`Emergency PO ${emergencyPo.epoNumber} email sent to supplier: ${supplier.email}`);
          } catch (emailError) {
            console.error("Error sending emergency PO email to supplier:", emailError);
          }
        }

        // Broadcast WebSocket update
        try {
          if ((global as any).broadcast) {
            (global as any).broadcast({
              type: 'EMERGENCY_PO_CREATED',
              data: emergencyPo
            });
          }
        } catch (wsError) {
          console.error("Error broadcasting WebSocket update:", wsError);
        }
      })().catch((err) => console.error("Emergency PO background tasks failed:", err));
    } catch (error) {
      console.error("Error creating emergency PO:", error);
      res.status(500).json({ message: "Failed to create emergency PO" });
    }
  });

  app.patch('/api/emergency-pos/:id/reconcile', isAuthenticated, async (req: any, res) => {
    try {
      // Only finance or admin can reconcile
      if (!(await can(req.user, 'emergency.reconcile'))) {
        return res.status(403).json({ message: "Unauthorized to reconcile" });
      }

      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid emergency PO ID" });
      }

      const user = await storage.getUser(req.user.id);
      const emergencyPo = await storage.updateEmergencyPo(id, {
        reconciledInQuickbooks: true,
        reconciledById: req.user.id,
        reconciledByName: `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email,
        reconciledAt: new Date()
      } as any);

      if (!emergencyPo) {
        return res.status(404).json({ message: "Emergency PO not found" });
      }

      res.json(emergencyPo);
    } catch (error) {
      console.error("Error reconciling emergency PO:", error);
      res.status(500).json({ message: "Failed to reconcile emergency PO" });
    }
  });

  // Notification routes
  app.get('/api/notifications', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const limit = parseInt(req.query.limit as string) || 50;
      
      const notifications = await storage.getNotifications(userId, limit);
      res.json(notifications);
    } catch (error) {
      console.error("Error fetching notifications:", error);
      res.status(500).json({ message: "Failed to fetch notifications" });
    }
  });

  app.get('/api/notifications/unread-count', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const count = await storage.getUnreadNotificationCount(userId);
      res.json({ count });
    } catch (error) {
      console.error("Error fetching unread notification count:", error);
      res.status(500).json({ message: "Failed to fetch unread notification count" });
    }
  });

  app.patch('/api/notifications/:id/read', isAuthenticated, async (req: any, res) => {
    try {
      const notificationId = parseInt(req.params.id);
      const userId = req.user.id;
      
      if (isNaN(notificationId)) {
        return res.status(400).json({ message: "Invalid notification ID" });
      }

      const success = await storage.markNotificationAsRead(notificationId, userId);
      if (!success) {
        return res.status(404).json({ message: "Notification not found or unauthorized" });
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Error marking notification as read:", error);
      res.status(500).json({ message: "Failed to mark notification as read" });
    }
  });

  app.patch('/api/notifications/read-all', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const success = await storage.markAllNotificationsAsRead(userId);
      res.json({ success });
    } catch (error) {
      console.error("Error marking all notifications as read:", error);
      res.status(500).json({ message: "Failed to mark all notifications as read" });
    }
  });

  app.delete('/api/notifications/:id', isAuthenticated, async (req: any, res) => {
    try {
      const notificationId = parseInt(req.params.id);
      const userId = req.user.id;
      
      if (isNaN(notificationId)) {
        return res.status(400).json({ message: "Invalid notification ID" });
      }

      const success = await storage.deleteNotification(notificationId, userId);
      if (!success) {
        return res.status(404).json({ message: "Notification not found or unauthorized" });
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting notification:", error);
      res.status(500).json({ message: "Failed to delete notification" });
    }
  });

  // Email Tracking Routes
  // In-process rate limiter for tracking pixel: max 30 hits per (token, ip) per 5 min.
  // Prevents inflated open counts and basic DoS. Single-process only; revisit if scaled.
  const pixelHitWindow = new Map<string, number[]>();
  const PIXEL_RATE_LIMIT = 30;
  const PIXEL_WINDOW_MS = 5 * 60 * 1000;
  const PIXEL_MAP_MAX = 5000;
  const BOT_UA_DENYLIST = [
    'googlebot', 'bingbot', 'ahrefsbot', 'yahoo', 'yandex', 'baidu',
    'facebookexternalhit', 'slackbot', 'discordbot', 'linkedinbot',
    'twitterbot', 'whatsapp', 'telegrambot', 'applebot',
    'headlesschrome', 'phantomjs', 'curl/', 'wget/', 'python-requests',
    'tracking-initialization'
  ];
  function isBotUserAgent(ua: string | undefined): boolean {
    if (!ua || ua.trim().length === 0) return true;
    const lower = ua.toLowerCase();
    return BOT_UA_DENYLIST.some(s => lower.includes(s));
  }
  function pixelHitAllowed(token: string, ip: string): boolean {
    const key = `${token}:${ip}`;
    const now = Date.now();
    const hits = (pixelHitWindow.get(key) || []).filter(t => now - t < PIXEL_WINDOW_MS);
    if (hits.length >= PIXEL_RATE_LIMIT) {
      pixelHitWindow.set(key, hits);
      return false;
    }
    hits.push(now);
    pixelHitWindow.set(key, hits);
    if (pixelHitWindow.size > PIXEL_MAP_MAX) {
      const cutoff = now - PIXEL_WINDOW_MS;
      for (const [k, arr] of pixelHitWindow) {
        const fresh = arr.filter(t => t > cutoff);
        if (fresh.length === 0) pixelHitWindow.delete(k);
        else pixelHitWindow.set(k, fresh);
      }
    }
    return true;
  }

  app.get('/api/track/pixel/:token', async (req, res) => {
    try {
      const { token } = req.params;
      const userAgent = req.get('User-Agent');
      const ipAddress = getClientIp(req);

      // Security validation: Validate token format
      if (!token || !/^[a-fA-F0-9-]{36}$/.test(token)) {
        console.error(`Invalid tracking token format: ${token}`);
        // Still return pixel even for invalid tokens to avoid suspicion
        const TrackingService = (await import('./trackingService')).default;
        const pixelBuffer = TrackingService.generatePixelBuffer();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        return res.send(pixelBuffer);
      }

      // Bot/crawler filter and per-(token,ip) rate limit — still return the pixel,
      // but skip the DB write so open counts stay clean.
      const isBot = isBotUserAgent(userAgent);
      const allowed = !isBot && pixelHitAllowed(token, ipAddress || 'unknown');
      if (isBot) console.log(`Tracking pixel skipped (bot UA): ${userAgent}`);
      else if (!allowed) console.log(`Tracking pixel rate-limited for token ${token} ip ${ipAddress}`);

      console.log(`Tracking pixel accessed for token: ${token}`);

      // Import tracking service
      const TrackingService = (await import('./trackingService')).default;

      // Find the email log for this tracking token
      const emailLog = allowed ? await db
        .select({
          id: emailLogs.id,
          entityType: emailLogs.emailType,
          entityId: emailLogs.entityId,
          recipientEmail: emailLogs.to
        })
        .from(emailLogs)
        .where(eq(emailLogs.trackingToken, token))
        .limit(1) : [];

      if (allowed && emailLog.length > 0) {
        const log = emailLog[0];

        try {
          // Log the tracking event (don't fail if this fails)
          await TrackingService.logTrackingEvent({
            trackingToken: token,
            eventType: 'opened',
            entityType: log.entityType ?? '',
            entityId: log.entityId ?? 0,
            recipientEmail: log.recipientEmail,
            userAgent,
            ipAddress
          });

          console.log(`Email opened: ${log.recipientEmail} - ${log.entityType} ${log.entityId}`);
        } catch (trackingError) {
          console.error('Failed to log tracking event:', trackingError);
          // Continue to serve pixel even if tracking fails
        }
      } else if (allowed) {
        console.warn(`No email log found for tracking token: ${token}`);
      }
      
      // Serve 1×1 transparent tracking pixel (invisible to recipient)
      const pixelBuffer = TrackingService.generatePixelBuffer();
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Length', pixelBuffer.length);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.send(pixelBuffer);
    } catch (error) {
      console.error('Error tracking pixel:', error);
      // Always return a pixel even if everything fails - critical for email display
      try {
        const TrackingService = (await import('./trackingService')).default;
        const pixelBuffer = TrackingService.generatePixelBuffer();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.send(pixelBuffer);
      } catch (fallbackError) {
        console.error('Failed to generate fallback pixel:', fallbackError);
        // Last resort: return empty response with proper headers
        res.setHeader('Content-Type', 'image/png');
        res.status(200).end();
      }
    }
  });
  
  
  // Tracking statistics API
  app.get('/api/tracking/stats', isAuthenticated, requirePermission('email_tracking.view'), async (req: any, res) => {
    try {
      const { entityType, entityId } = req.query;
      
      const TrackingService = (await import('./trackingService')).default;
      
      if (entityType && entityId) {
        const stats = await TrackingService.getEntityTrackingStats(entityType, parseInt(entityId));
        res.json(stats);
      } else {
        const stats = await TrackingService.getOverallTrackingStats();
        res.json(stats);
      }
    } catch (error) {
      console.error('Error fetching tracking stats:', error);
      res.status(500).json({ message: 'Failed to fetch tracking stats' });
    }
  });
  
  app.get('/api/tracking/emails', isAuthenticated, requirePermission('email_tracking.view'), async (req: any, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      
      const TrackingService = (await import('./trackingService')).default;
      const trackingData = await TrackingService.getEmailTrackingData(limit);
      
      res.json(trackingData);
    } catch (error) {
      console.error('Error fetching email tracking data:', error);
      res.status(500).json({ message: 'Failed to fetch email tracking data' });
    }
  });

  // Get email tracking status for a specific purchase order
  app.get('/api/purchase-orders/:id/email-tracking', isAuthenticated, requirePermission('purchase_orders.email'), async (req: any, res) => {
    try {
      const purchaseOrderId = parseInt(req.params.id);
      if (isNaN(purchaseOrderId)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      // Get emails sent for this purchase order
      const emails = await db
        .select({
          id: emailLogs.id,
          to: emailLogs.to,
          cc: emailLogs.cc,
          sentAt: emailLogs.sentAt,
          trackingToken: emailLogs.trackingToken
        })
        .from(emailLogs)
        .where(and(
          eq(emailLogs.emailType, 'purchase_order'),
          eq(emailLogs.entityId, purchaseOrderId),
          eq(emailLogs.companyId, currentCompanyId())
        ))
        .orderBy(desc(emailLogs.sentAt));

      if (emails.length === 0) {
        return res.json({ hasEmails: false });
      }

      // Get tracking events for these emails (only for primary recipients - TO field)
      const emailIds = emails.map(e => e.id);
      const trackingEvents = await db
        .select()
        .from(emailTracking)
        .where(and(
          eq(emailTracking.entityType, 'purchase_order'),
          eq(emailTracking.entityId, purchaseOrderId),
          eq(emailTracking.eventType, 'opened')
        ))
        .orderBy(desc(emailTracking.timestamp));

      // Filter tracking events to only include primary recipients (TO field, not CC)
      const primaryRecipientOpens = trackingEvents.filter(event => {
        const email = emails.find(e => e.id === event.emailLogId);
        return email && event.recipientEmail === email.to; // Only track primary recipient
      });

      const latestEmail = emails[0];
      const hasBeenViewed = primaryRecipientOpens.length > 0;
      const viewedAt = hasBeenViewed ? primaryRecipientOpens[0].timestamp : null;

      res.json({
        hasEmails: true,
        latestEmailSentAt: latestEmail.sentAt,
        hasBeenViewed,
        viewedAt,
        primaryRecipient: latestEmail.to,
        viewCount: primaryRecipientOpens.length
      });

    } catch (error) {
      console.error('Error fetching purchase order email tracking:', error);
      res.status(500).json({ message: 'Failed to fetch email tracking data' });
    }
  });

  // ============== Vehicle / Fleet Management Routes ==============
  
  // Get all vehicles
  app.get('/api/vehicles', isAuthenticated, requirePermission('vehicles.view'), async (req: any, res) => {
    try {
      const vehicles = await storage.getVehicles();
      res.json(vehicles);
    } catch (error) {
      console.error('Error fetching vehicles:', error);
      res.status(500).json({ message: 'Failed to fetch vehicles' });
    }
  });

  // Get single vehicle
  app.get('/api/vehicles/:id', isAuthenticated, requirePermission('vehicles.view'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      const vehicle = await storage.getVehicle(id);
      if (!vehicle) {
        return res.status(404).json({ message: 'Vehicle not found' });
      }
      res.json(vehicle);
    } catch (error) {
      console.error('Error fetching vehicle:', error);
      res.status(500).json({ message: 'Failed to fetch vehicle' });
    }
  });

  // Create vehicle
  app.post('/api/vehicles', isAuthenticated, requirePermission('vehicles.manage'), async (req: any, res) => {
    try {
      const validatedData = insertVehicleSchema.parse(req.body);
      const vehicle = await storage.createVehicle(validatedData);
      res.status(201).json(vehicle);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error('Error creating vehicle:', error);
      res.status(500).json({ message: 'Failed to create vehicle' });
    }
  });

  // Update vehicle
  app.patch('/api/vehicles/:id', isAuthenticated, requirePermission('vehicles.manage'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      const validatedData = insertVehicleSchema.partial().parse(req.body);
      const vehicle = await storage.updateVehicle(id, validatedData);
      if (!vehicle) {
        return res.status(404).json({ message: 'Vehicle not found' });
      }
      res.json(vehicle);
    } catch (error) {
      if (error instanceof ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error('Error updating vehicle:', error);
      res.status(500).json({ message: 'Failed to update vehicle' });
    }
  });

  // Delete vehicle
  app.delete('/api/vehicles/:id', isAuthenticated, requirePermission('vehicles.manage'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      const success = await storage.deleteVehicle(id);
      if (!success) {
        return res.status(404).json({ message: 'Vehicle not found' });
      }
      res.json({ message: 'Vehicle deleted successfully' });
    } catch (error) {
      console.error('Error deleting vehicle:', error);
      res.status(500).json({ message: 'Failed to delete vehicle' });
    }
  });

  // Get cached MOT data for a vehicle with smart refresh logic
  app.get('/api/vehicles/:id/mot-data', isAuthenticated, requirePermission('vehicles.view'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      const vehicle = await storage.getVehicle(id);
      
      if (!vehicle) {
        return res.status(404).json({ message: 'Vehicle not found' });
      }
      
      const now = new Date();
      const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);
      
      // Check if we have cached MOT data
      const hasCachedData = vehicle.motData && vehicle.motDataFetchedAt;
      const cacheAge = vehicle.motDataFetchedAt ? new Date(vehicle.motDataFetchedAt) : null;
      const isCacheStale = !cacheAge || cacheAge < fourHoursAgo;
      
      // Check if MOT has expired
      const motExpired = vehicle.motDate ? new Date(vehicle.motDate) < now : true;
      
      // Determine if we need to refresh from DVSA API
      // Only refresh if: no cache, OR (cache is stale AND MOT has expired)
      const needsRefresh = !hasCachedData || (isCacheStale && motExpired);
      
      if (needsRefresh) {
        // Check if DVSA credentials are configured
        if (!process.env.DVSA_CLIENT_ID || !process.env.DVSA_API_KEY) {
          // Return basic vehicle data if API not configured
          return res.json({
            registration: vehicle.registration,
            make: vehicle.make,
            model: vehicle.model,
            colour: vehicle.colour || '',
            fuelType: vehicle.fuelType || '',
            engineSize: vehicle.engineSize || '',
            motExpiry: vehicle.motDate,
            latestMileage: null,
            motTests: [],
            cached: false,
            message: 'DVSA API not configured'
          });
        }
        
        try {
          // Get access token
          const accessToken = await getDvsaAccessToken();
          const apiKey = process.env.DVSA_API_KEY;
          const dvsaUrl = `https://history.mot.api.gov.uk/v1/trade/vehicles/registration/${encodeURIComponent(vehicle.registration)}`;
          
          const dvsaResponse = await fetch(dvsaUrl, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'X-API-Key': apiKey!,
              'Accept': 'application/json'
            }
          });
          
          if (dvsaResponse.ok) {
            const vehicleData = await dvsaResponse.json();
            const dvsaVehicle = Array.isArray(vehicleData) ? vehicleData[0] : vehicleData;
            
            if (dvsaVehicle) {
              // Process and structure the MOT data
              let motExpiry: string | null = null;
              let latestMileage: number | null = null;
              let sortedMotTests: any[] = [];
              
              if (dvsaVehicle.motTests && Array.isArray(dvsaVehicle.motTests) && dvsaVehicle.motTests.length > 0) {
                sortedMotTests = [...dvsaVehicle.motTests].sort((a: any, b: any) => {
                  const dateA = new Date(a.completedDate || a.expiryDate || 0);
                  const dateB = new Date(b.completedDate || b.expiryDate || 0);
                  return dateB.getTime() - dateA.getTime();
                });

                // Use most recent PASSED test for expiry — failed tests have no expiryDate
                const passedTests = sortedMotTests.filter((t: any) =>
                  typeof t.testResult === 'string' && t.testResult.toUpperCase() === 'PASSED'
                );
                const latestPassedTest = passedTests[0] ?? sortedMotTests[0];
                if (latestPassedTest?.expiryDate) {
                  const expiryDate = latestPassedTest.expiryDate;
                  if (expiryDate.includes('.')) {
                    const parts = expiryDate.split('.');
                    motExpiry = `${parts[2]}-${parts[1]}-${parts[0]}`;
                  } else {
                    motExpiry = expiryDate;
                  }
                }

                // Mileage from most recent test regardless of result
                const latestTest = sortedMotTests[0];
                if (latestTest.odometerValue) {
                  latestMileage = parseInt(latestTest.odometerValue, 10);
                }
              }
              
              const motDataPayload = {
                registration: dvsaVehicle.registration || vehicle.registration,
                make: dvsaVehicle.make || vehicle.make,
                model: dvsaVehicle.model || vehicle.model,
                colour: dvsaVehicle.primaryColour || dvsaVehicle.colour || '',
                fuelType: dvsaVehicle.fuelType || '',
                engineSize: dvsaVehicle.engineSize || '',
                motExpiry: motExpiry,
                latestMileage: latestMileage,
                motTests: sortedMotTests.map((test: any) => ({
                  completedDate: test.completedDate || null,
                  expiryDate: test.expiryDate || null,
                  testResult: test.testResult || '',
                  odometerValue: test.odometerValue ? parseInt(test.odometerValue, 10) : null,
                  odometerUnit: test.odometerUnit || 'mi',
                  motTestNumber: test.motTestNumber || '',
                  rfrAndComments: test.rfrAndComments || []
                }))
              };
              
              // Save to database for caching
              await storage.updateVehicle(id, {
                motData: motDataPayload,
                motDataFetchedAt: now,
                // Also update these fields if we got them from DVSA
                fuelType: dvsaVehicle.fuelType || vehicle.fuelType,
                engineSize: dvsaVehicle.engineSize || vehicle.engineSize,
                colour: dvsaVehicle.primaryColour || dvsaVehicle.colour || vehicle.colour,
                motDate: motExpiry || vehicle.motDate
              });
              
              return res.json({
                ...motDataPayload,
                cached: false,
                fetchedAt: now.toISOString()
              });
            }
          }
          
          // If DVSA fetch failed, fall through to return cached/basic data
        } catch (dvsaError) {
          console.error('Error fetching from DVSA API:', dvsaError);
          // Fall through to return cached data
        }
      }
      
      // Return cached data if available
      if (hasCachedData && vehicle.motData) {
        const cachedData = vehicle.motData as any;
        return res.json({
          ...cachedData,
          cached: true,
          fetchedAt: vehicle.motDataFetchedAt ? new Date(vehicle.motDataFetchedAt).toISOString() : null
        });
      }
      
      // Return basic vehicle data as fallback
      res.json({
        registration: vehicle.registration,
        make: vehicle.make,
        model: vehicle.model,
        colour: vehicle.colour || '',
        fuelType: vehicle.fuelType || '',
        engineSize: vehicle.engineSize || '',
        motExpiry: vehicle.motDate,
        latestMileage: null,
        motTests: [],
        cached: false,
        message: 'No MOT data available'
      });
      
    } catch (error) {
      console.error('Error fetching vehicle MOT data:', error);
      res.status(500).json({ message: 'Failed to fetch vehicle MOT data' });
    }
  });

  // ============== DVSA Vehicle Lookup (MOT API) ==============
  
  // In-memory token cache for DVSA OAuth2
  let dvsaTokenCache: { accessToken: string; expiresAt: number } | null = null;
  
  async function getDvsaAccessToken(): Promise<string> {
    const now = Date.now();
    
    // Return cached token if still valid (with 60s safety margin)
    if (dvsaTokenCache && dvsaTokenCache.expiresAt > now + 60000) {
      return dvsaTokenCache.accessToken;
    }
    
    const tokenUrl = process.env.DVSA_TOKEN_URL;
    const clientId = process.env.DVSA_CLIENT_ID;
    const clientSecret = process.env.DVSA_CLIENT_SECRET;
    const scope = process.env.DVSA_SCOPE_URL;
    
    if (!tokenUrl || !clientId || !clientSecret || !scope) {
      throw new Error('DVSA API credentials not configured');
    }
    
    const params = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
      scope: scope
    });
    
    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params.toString()
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('DVSA token exchange failed:', response.status, errorText);
      throw new Error('Failed to authenticate with DVSA API');
    }
    
    const data = await response.json();
    
    // Cache the token
    dvsaTokenCache = {
      accessToken: data.access_token,
      expiresAt: now + (data.expires_in * 1000)
    };
    
    return data.access_token;
  }
  
  // Vehicle lookup endpoint using DVSA Trade API
  app.get('/api/vehicle-lookup', isAuthenticated, requirePermission('vehicles.view'), async (req: any, res) => {
    try {
      const registration = (req.query.registration as string || '').toUpperCase().replace(/\s+/g, '');
      
      if (!registration || registration.length < 2) {
        return res.status(400).json({ message: 'Please provide a valid registration number' });
      }
      
      // Check if DVSA credentials are configured
      if (!process.env.DVSA_CLIENT_ID || !process.env.DVSA_API_KEY) {
        return res.status(503).json({ message: 'DVSA API not configured. Please add your API credentials.' });
      }
      
      // Get access token (uses cache if available)
      let accessToken: string;
      try {
        accessToken = await getDvsaAccessToken();
      } catch (authError) {
        console.error('DVSA auth error:', authError);
        return res.status(503).json({ message: 'Unable to connect to DVSA service' });
      }
      
      // Call MOT History API (correct endpoint)
      const apiKey = process.env.DVSA_API_KEY;
      const dvsaUrl = `https://history.mot.api.gov.uk/v1/trade/vehicles/registration/${encodeURIComponent(registration)}`;
      
      const dvsaResponse = await fetch(dvsaUrl, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'X-API-Key': apiKey!,
          'Accept': 'application/json'
        }
      });
      
      if (dvsaResponse.status === 404) {
        return res.status(404).json({ message: 'Vehicle not found. Please check the registration number.' });
      }
      
      if (dvsaResponse.status === 401 || dvsaResponse.status === 403) {
        // Clear cached token and retry once
        dvsaTokenCache = null;
        try {
          accessToken = await getDvsaAccessToken();
          const retryUrl = `https://history.mot.api.gov.uk/v1/trade/vehicles/registration/${encodeURIComponent(registration)}`;
          const retryResponse = await fetch(retryUrl, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'X-API-Key': apiKey!,
              'Accept': 'application/json'
            }
          });
          
          if (!retryResponse.ok) {
            return res.status(503).json({ message: 'DVSA service authentication failed' });
          }
          
          const retryData = await retryResponse.json();
          return processVehicleData(retryData, res);
        } catch (retryError) {
          return res.status(503).json({ message: 'DVSA service authentication failed' });
        }
      }
      
      if (!dvsaResponse.ok) {
        console.error('DVSA API error:', dvsaResponse.status);
        return res.status(503).json({ message: 'DVSA service temporarily unavailable' });
      }
      
      const vehicleData = await dvsaResponse.json();
      return processVehicleData(vehicleData, res);
      
    } catch (error) {
      console.error('Vehicle lookup error:', error);
      res.status(500).json({ message: 'Failed to lookup vehicle' });
    }
  });
  
  function processVehicleData(data: any, res: Response) {
    try {
      // DVSA returns an array of vehicles (usually just one)
      const vehicle = Array.isArray(data) ? data[0] : data;
      
      if (!vehicle) {
        return res.status(404).json({ message: 'Vehicle not found' });
      }
      
      // Find the latest MOT test by sorting by completedDate
      let motExpiry: string | null = null;
      let latestMileage: number | null = null;
      let sortedMotTests: any[] = [];
      
      if (vehicle.motTests && Array.isArray(vehicle.motTests) && vehicle.motTests.length > 0) {
        // Sort by completedDate descending to get the most recent
        sortedMotTests = [...vehicle.motTests].sort((a: any, b: any) => {
          const dateA = new Date(a.completedDate || a.expiryDate || 0);
          const dateB = new Date(b.completedDate || b.expiryDate || 0);
          return dateB.getTime() - dateA.getTime();
        });

        // Get expiry date from most recent PASSED test — failed tests have no expiryDate
        const passedTests = sortedMotTests.filter((t: any) =>
          typeof t.testResult === 'string' && t.testResult.toUpperCase() === 'PASSED'
        );
        const latestPassedTest = passedTests[0] ?? sortedMotTests[0];
        if (latestPassedTest?.expiryDate) {
          const expiryDate = latestPassedTest.expiryDate;
          if (expiryDate.includes('.')) {
            const parts = expiryDate.split('.');
            motExpiry = `${parts[2]}-${parts[1]}-${parts[0]}`;
          } else {
            motExpiry = expiryDate;
          }
        }

        // Get mileage from most recent test regardless of result
        const latestTest = sortedMotTests[0];
        if (latestTest.odometerValue) {
          latestMileage = parseInt(latestTest.odometerValue, 10);
        }
      }
      
      // Return normalized vehicle data with full MOT history
      res.json({
        registration: vehicle.registration || '',
        make: vehicle.make || '',
        model: vehicle.model || '',
        colour: vehicle.primaryColour || vehicle.colour || '',
        fuelType: vehicle.fuelType || '',
        engineSize: vehicle.engineSize || '',
        motExpiry: motExpiry,
        latestMileage: latestMileage,
        taxExpiry: null, // DVSA MOT API doesn't provide tax data
        motTests: sortedMotTests.map((test: any) => ({
          completedDate: test.completedDate || null,
          expiryDate: test.expiryDate || null,
          testResult: test.testResult || '',
          odometerValue: test.odometerValue ? parseInt(test.odometerValue, 10) : null,
          odometerUnit: test.odometerUnit || 'mi',
          motTestNumber: test.motTestNumber || '',
          rfrAndComments: test.rfrAndComments || [] // Contains defects and advisories
        }))
      });
    } catch (parseError) {
      console.error('Error parsing DVSA response:', parseError);
      res.status(500).json({ message: 'Error processing vehicle data' });
    }
  }

  // ============================================================
  // COMPLIANCE — Insurance Documents
  // ============================================================

  // GET all insurance documents (all authenticated users)
  app.get('/api/compliance/insurance', isAuthenticated, requirePermission('compliance.view'), async (_req, res) => {
    try {
      const docs = await storage.getInsuranceDocuments();
      res.json(docs);
    } catch (error) {
      console.error("Error fetching insurance documents:", error);
      res.status(500).json({ message: "Failed to fetch insurance documents" });
    }
  });

  // GET single insurance document
  app.get('/api/compliance/insurance/:id', isAuthenticated, requirePermission('compliance.view'), async (req, res) => {
    try {
      const doc = await storage.getInsuranceDocumentById(parseInt(req.params.id));
      if (!doc) return res.status(404).json({ message: "Document not found" });
      res.json(doc);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch document" });
    }
  });

  // POST create insurance document (compliance/admin only)
  app.post('/api/compliance/insurance', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'compliance.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      const data = { ...req.body, addedById: req.user.id };
      const doc = await storage.createInsuranceDocument(data);
      res.status(201).json(doc);
    } catch (error) {
      console.error("Error creating insurance document:", error);
      res.status(500).json({ message: "Failed to create document" });
    }
  });

  // PUT update insurance document (compliance/admin only)
  app.put('/api/compliance/insurance/:id', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'compliance.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      const doc = await storage.updateInsuranceDocument(parseInt(req.params.id), req.body);
      res.json(doc);
    } catch (error) {
      console.error("Error updating insurance document:", error);
      res.status(500).json({ message: "Failed to update document" });
    }
  });

  // DELETE insurance document (compliance/admin only)
  app.delete('/api/compliance/insurance/:id', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'compliance.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      await storage.deleteInsuranceDocument(parseInt(req.params.id));
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting insurance document:", error);
      res.status(500).json({ message: "Failed to delete document" });
    }
  });

  // POST manually trigger expiry reminder emails (compliance/admin only)
  app.post('/api/compliance/send-reminders', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'compliance.send_reminders'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      const result = await checkAndSendExpiryReminders();
      res.json({
        message: result.emailsSent > 0
          ? `Sent reminders to ${result.emailsSent} user(s) for ${result.docsFound} expiring document(s).`
          : "No documents are currently expiring — no emails were sent.",
        emailsSent: result.emailsSent,
        docsFound: result.docsFound,
      });
    } catch (error) {
      console.error("Error sending compliance reminders:", error);
      res.status(500).json({ message: "Failed to send compliance reminders" });
    }
  });

  // ============== Management Calendar ==============

  app.get('/api/calendar/events', isAuthenticated, requirePermission('calendar.view'), async (_req, res) => {
    try {
      const [vehicles, certifications, insuranceDocs, subcontractorList] = await Promise.all([
        storage.getVehicles().catch(e => { console.error('[calendar] getVehicles failed:', e); return []; }),
        storage.getActiveEmployeeCertificationsForCalendar().catch(e => { console.error('[calendar] getActiveEmployeeCertificationsForCalendar failed:', e); return []; }),
        storage.getInsuranceDocuments().catch(e => { console.error('[calendar] getInsuranceDocuments failed:', e); return []; }),
        storage.getSubcontractors().catch(e => { console.error('[calendar] getSubcontractors failed:', e); return []; }),
      ]);

      console.log(`[calendar] rows — vehicles:${vehicles.length} certs:${certifications.length} insurance:${insuranceDocs.length} subs:${subcontractorList.length}`);
      if (vehicles.length === 0 && certifications.length === 0 && insuranceDocs.length === 0 && subcontractorList.length === 0) {
        console.warn('[calendar] All source tables returned 0 rows — database may be empty or unreachable. Check employee_certifications, vehicles, insurance_documents, subcontractors tables.');
      }

      const events: {
        id: string;
        title: string;
        date: string;
        type: string;
        category: string;
        daysUntil: number;
        link: string;
      }[] = [];

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Handles both string ("YYYY-MM-DD") and Date objects (timestamp columns)
      const toDateString = (val: string | Date | null | undefined): string | null => {
        if (!val) return null;
        if (val instanceof Date) return val.toISOString().split('T')[0];
        return val.includes('T') ? val.split('T')[0] : val;
      };

      const daysUntil = (val: string | Date | null | undefined): number => {
        const dateStr = toDateString(val);
        if (!dateStr) return Infinity;
        const d = new Date(dateStr + 'T00:00:00');
        return Math.ceil((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      };

      // Fleet events — skip inactive/sold vehicles
      for (const v of vehicles) {
        if (v.status !== 'active') continue;
        if (v.motDate) events.push({ id: `mot-${v.id}`, title: `MOT — ${v.registration}`, date: toDateString(v.motDate)!, type: 'mot', category: 'fleet', daysUntil: daysUntil(v.motDate), link: '/fleet' });
        if (v.taxDate) events.push({ id: `tax-${v.id}`, title: `Road Tax — ${v.registration}`, date: toDateString(v.taxDate)!, type: 'tax', category: 'fleet', daysUntil: daysUntil(v.taxDate), link: '/fleet' });
        if (v.serviceDate) events.push({ id: `service-${v.id}`, title: `Service — ${v.registration}`, date: toDateString(v.serviceDate)!, type: 'service', category: 'fleet', daysUntil: daysUntil(v.serviceDate), link: '/fleet' });
        if (v.insuranceDate) events.push({ id: `vins-${v.id}`, title: `Vehicle Insurance — ${v.registration}`, date: toDateString(v.insuranceDate)!, type: 'vehicle_insurance', category: 'fleet', daysUntil: daysUntil(v.insuranceDate), link: '/fleet' });
      }

      // Training matrix events — only active employees (filtered at DB level)
      for (const c of certifications) {
        const name = c.employee ? `${c.employee.firstName ?? ''} ${c.employee.lastName ?? ''}`.trim() : 'Unknown';
        const certName = c.certificationType?.name ?? 'Certification';
        const dateStr = toDateString(c.expiryDate);
        if (dateStr) events.push({ id: `cert-${c.id}`, title: `${certName} — ${name}`, date: dateStr, type: 'certification', category: 'training', daysUntil: daysUntil(c.expiryDate), link: '/training-matrix' });
      }

      // Compliance events — deduplicate: per doc type keep only the one with the latest expiryDate
      const latestByType = new Map<string, typeof insuranceDocs[0]>();
      for (const doc of insuranceDocs) {
        const existing = latestByType.get(doc.type);
        if (!existing || daysUntil(doc.expiryDate) > daysUntil(existing.expiryDate)) {
          latestByType.set(doc.type, doc);
        }
      }
      for (const doc of latestByType.values()) {
        const dateStr = toDateString(doc.expiryDate);
        if (dateStr) events.push({ id: `comp-${doc.id}`, title: `${doc.name} (${doc.type})`, date: dateStr, type: 'compliance', category: 'compliance', daysUntil: daysUntil(doc.expiryDate), link: '/compliance' });
      }

      // Subcontractor insurance expiry events — skip inactive subcontractors
      for (const sub of subcontractorList) {
        if (sub.status !== 'active') continue;
        if (sub.publicLiabilityExpiryDate) {
          const dateStr = toDateString(sub.publicLiabilityExpiryDate);
          if (dateStr) events.push({ id: `sub-pl-${sub.id}`, title: `Public Liability — ${sub.name}`, date: dateStr, type: 'subcontractor_insurance', category: 'compliance', daysUntil: daysUntil(sub.publicLiabilityExpiryDate), link: '/subcontractors' });
        }
        if (sub.employerLiabilityExpiryDate) {
          const dateStr = toDateString(sub.employerLiabilityExpiryDate);
          if (dateStr) events.push({ id: `sub-el-${sub.id}`, title: `Employer Liability — ${sub.name}`, date: dateStr, type: 'subcontractor_insurance', category: 'compliance', daysUntil: daysUntil(sub.employerLiabilityExpiryDate), link: '/subcontractors' });
        }
      }

      // Sort by date ascending
      events.sort((a, b) => a.daysUntil - b.daysUntil);

      res.json(events);
    } catch (error) {
      console.error('Error fetching calendar events:', error);
      res.status(500).json({ message: 'Failed to fetch calendar events' });
    }
  });

  // ===== QuickBooks OAuth =====
  // Start the OAuth flow — redirects the admin to Intuit's consent screen.
  app.get('/api/quickbooks/connect', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'quickbooks.manage'))) {
      return res.status(403).json({ message: "Only admins can connect QuickBooks" });
    }
    try {
      // The signed state carries this admin's authorisation through Intuit and back
      // to the callback, which cannot see the session cookie (see below).
      const authUri = getQuickBooksAuthUri(createQuickBooksOAuthState(req.user.id, currentCompanyId()));
      res.redirect(authUri);
    } catch (error) {
      console.error('Error starting QuickBooks OAuth:', error);
      res.status(500).json({ message: error instanceof Error ? error.message : 'Failed to start QuickBooks connection' });
    }
  });

  // OAuth callback — Intuit redirects here (QB_REDIRECT_URI) with the auth code.
  //
  // Deliberately NOT behind isAuthenticated: this is a cross-site top-level redirect
  // from Intuit, so the session cookie (secure + sameSite=lax) may not be sent and the
  // admin would get a 401 instead of a completed connection. Authorisation comes from
  // the HMAC-signed `state` minted at /connect, re-checked against the user's current
  // role below.
  app.get('/api/quickbooks/callback', async (req, res) => {
    try {
      const verified = verifyQuickBooksOAuthState(req.query.state);
      if (!verified) {
        console.warn('QuickBooks callback rejected: missing, tampered or expired state');
        return res.redirect('/settings?quickbooks=error');
      }

      // Re-check the role at callback time — the state only proves who started the flow.
      const initiator = await storage.getUser(verified.userId);
      if (!initiator || !(await can(initiator, 'quickbooks.manage'))) {
        console.warn('QuickBooks callback rejected: initiator is no longer an admin');
        return res.redirect('/settings?quickbooks=error');
      }

      // ...and that they can still work in the company being connected.
      const initiatorCompanies = await getUserCompanySummaries(initiator.id);
      if (!initiatorCompanies.some(c => c.id === verified.companyId)) {
        console.warn('QuickBooks callback rejected: initiator no longer has access to the company');
        return res.redirect('/settings?quickbooks=error');
      }

      // intuit-oauth expects the full callback URL (query string included)
      const fullUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
      await runWithCompany(verified.companyId, () => createQuickBooksToken(fullUrl));
      // Send the admin back into the app with a success flag
      res.redirect('/settings?quickbooks=connected');
    } catch (error) {
      console.error('Error completing QuickBooks OAuth:', error);
      res.redirect('/settings?quickbooks=error');
    }
  });

  // ---- Roles & permissions -------------------------------------------------------------
  // The signed-in user's own permissions, used by the client to show or hide features.
  app.get('/api/permissions/me', isAuthenticated, async (req: any, res) => {
    try {
      const permissions = await getPermissionsForRole(req.user.role);
      res.json({ role: req.user.role, permissions: Array.from(permissions) });
    } catch (error) {
      console.error('Error fetching own permissions:', error);
      res.status(500).json({ message: "Failed to fetch permissions" });
    }
  });

  // Administrator overview: every role, every permission and the current matrix.
  app.get('/api/permissions', isAuthenticated, requirePermission('permissions.manage'), async (_req: any, res) => {
    try {
      const [users, overrides] = await Promise.all([storage.getUsers(), getOverrides()]);
      const matrix: Record<string, Record<string, boolean>> = {};
      const roles = await Promise.all(ROLES.map(async (role) => {
        const held = await getPermissionsForRole(role);
        matrix[role] = Object.fromEntries(PERMISSIONS.map((p) => [p.key, held.has(p.key)]));
        return {
          role,
          label: ROLE_META[role].label,
          description: ROLE_META[role].description,
          userCount: users.filter((u) => u.role === role && u.isActive !== false).length,
          grantedCount: held.size,
          customised: overrides.get(role) ? Array.from(overrides.get(role)!.entries()).some(([k, v]) => v !== isGrantedByDefault(role, k)) : false,
        };
      }));
      res.json({
        roles,
        modules: PERMISSION_MODULES,
        permissions: PERMISSIONS.map(({ key, label, description, module, adminOnly }) => ({ key, label, description, module, adminOnly: !!adminOnly })),
        matrix,
      });
    } catch (error) {
      console.error('Error fetching permission matrix:', error);
      res.status(500).json({ message: "Failed to fetch permissions" });
    }
  });

  app.put('/api/permissions', isAuthenticated, requirePermission('permissions.manage'), async (req: any, res) => {
    try {
      const changes = req.body?.changes;
      if (!Array.isArray(changes) || changes.length === 0 || changes.length > 1000) {
        return res.status(400).json({ message: "Provide a list of changes" });
      }
      const valid: { role: string; permission: string; granted: boolean }[] = [];
      for (const change of changes) {
        const { role, permission, granted } = change ?? {};
        if (!isKnownRole(role) || !isKnownPermission(permission) || typeof granted !== 'boolean') {
          return res.status(400).json({ message: "Invalid role, permission or value" });
        }
        if (role === 'admin') {
          return res.status(400).json({ message: "Administrator permissions cannot be changed" });
        }
        if (getPermissionDef(permission)?.adminOnly && granted) {
          return res.status(400).json({ message: `"${getPermissionDef(permission)!.label}" can only be held by Administrators` });
        }
        valid.push({ role, permission, granted });
      }
      const name = [req.user.firstName, req.user.lastName].filter(Boolean).join(' ') || req.user.email;
      await storage.setRolePermissions(valid, name);
      invalidatePermissionCache();
      try {
        await storage.createSystemLog({
          userId: req.user.id,
          userName: name,
          userEmail: req.user.email,
          action: 'permissions_updated',
          entityType: 'role_permissions',
          details: { changes: valid },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined,
        });
      } catch (logError) {
        console.error('Error logging permission change:', logError);
      }
      res.json({ updated: valid.length });
    } catch (error) {
      console.error('Error updating permissions:', error);
      res.status(500).json({ message: "Failed to update permissions" });
    }
  });

  app.post('/api/permissions/reset', isAuthenticated, requirePermission('permissions.manage'), async (req: any, res) => {
    try {
      const role = req.body?.role;
      if (!isKnownRole(role) || role === 'admin') {
        return res.status(400).json({ message: "Choose a role other than Administrator" });
      }
      await storage.resetRolePermissions(role);
      invalidatePermissionCache();
      const name = [req.user.firstName, req.user.lastName].filter(Boolean).join(' ') || req.user.email;
      try {
        await storage.createSystemLog({
          userId: req.user.id,
          userName: name,
          userEmail: req.user.email,
          action: 'permissions_reset',
          entityType: 'role_permissions',
          details: { role },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined,
        });
      } catch (logError) {
        console.error('Error logging permission reset:', logError);
      }
      res.json({ reset: role });
    } catch (error) {
      console.error('Error resetting permissions:', error);
      res.status(500).json({ message: "Failed to reset permissions" });
    }
  });

  // Company details printed on requisition / PO PDFs — Finance team, Financial Controller and admin only

  // Report email settings: who receives the compliance report and expired-cards alert
  app.get('/api/settings/reports', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'report_settings.manage'))) {
      return res.status(403).json({ message: "Access denied" });
    }
    try {
      res.json(await getReportSettings());
    } catch (error) {
      console.error("Error fetching report settings:", error);
      res.status(500).json({ message: "Failed to fetch report settings" });
    }
  });

  app.put('/api/settings/reports', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'report_settings.manage'))) {
      return res.status(403).json({ message: "Access denied" });
    }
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

  app.get('/api/company-settings', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'company_settings.manage'))) {
      return res.status(403).json({ message: "Access denied" });
    }
    try {
      res.json(await storage.getCompanySettings());
    } catch (error) {
      console.error('Error fetching company settings:', error);
      res.status(500).json({ message: "Failed to fetch company settings" });
    }
  });

  app.put('/api/company-settings', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'company_settings.manage'))) {
      return res.status(403).json({ message: "Access denied" });
    }
    const parsed = companySettingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message || "Invalid company settings" });
    }
    try {
      const name = [req.user.firstName, req.user.lastName].filter(Boolean).join(' ') || req.user.email;
      res.json(await storage.updateCompanySettings(parsed.data, name));
    } catch (error) {
      console.error('Error updating company settings:', error);
      res.status(500).json({ message: "Failed to update company settings" });
    }
  });

  // Connection status — does a valid token exist?
  app.get('/api/quickbooks/status', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'quickbooks.view'))) {
      return res.status(403).json({ message: "Access denied" });
    }
    try {
      // Opportunistic self-heal: if the token is due for refresh and the
      // scheduled cron happened to be missed, refresh it right here so the
      // page never shows a stale/expired connection to admin or finance.
      try {
        await ensureQuickBooksTokenFresh();
      } catch (refreshErr) {
        console.error('QuickBooks opportunistic refresh failed (will still report current status):', refreshErr);
      }

      const tokens = await storage.getQuickBooksTokens();
      if (!tokens) {
        return res.json({ connected: false });
      }
      res.json({
        connected: true,
        realmId: tokens.realmId,
        environment: process.env.QB_ENVIRONMENT || 'sandbox',
        expiresAt: tokens.expiresAt,
        expired: tokens.expiresAt ? new Date(tokens.expiresAt) < new Date() : true,
        updatedAt: tokens.updatedAt,
      });
    } catch (error) {
      console.error('Error fetching QuickBooks status:', error);
      res.status(500).json({ message: 'Failed to fetch QuickBooks status' });
    }
  });

  // QuickBooks projects/customers, for picking a project's QB Project Ref.
  // Any authenticated user, because anyone who can edit a project needs the list —
  // it exposes only project/customer names, no financial data.
  app.get('/api/quickbooks/customers', isAuthenticated, requirePermission('quickbooks.view'), async (_req, res) => {
    try {
      const customers = await fetchQuickBooksCustomers();
      // Projects first, then plain customers; alphabetical within each group.
      customers.sort((a, b) => {
        if (a.isProject !== b.isProject) return a.isProject ? -1 : 1;
        return a.fullName.localeCompare(b.fullName);
      });
      res.json(customers);
    } catch (error) {
      if (error instanceof QuickBooksNotConnectedError) {
        return res.status(409).json({ message: 'QuickBooks is not connected', connected: false });
      }
      // Log only the extracted detail — the raw axios error carries the bearer and
      // refresh tokens in its config/headers and must never reach the logs.
      const detail = describeQuickBooksError(error);
      console.error('Error fetching QuickBooks customers:', detail);
      res.status(502).json({ message: 'Failed to fetch projects from QuickBooks', detail });
    }
  });

  // Disconnect — remove the stored connection.
  app.delete('/api/quickbooks/disconnect', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'quickbooks.manage'))) {
      return res.status(403).json({ message: "Only admins can disconnect QuickBooks" });
    }
    try {
      await storage.clearQuickBooksTokens();
      res.json({ message: 'QuickBooks disconnected' });
    } catch (error) {
      console.error('Error disconnecting QuickBooks:', error);
      res.status(500).json({ message: 'Failed to disconnect QuickBooks' });
    }
  });

  // Intuit "Disconnect URL" — the browser is redirected here (no session context
  // guaranteed) when a user disconnects the app from inside QuickBooks itself.
  // Unauthenticated by design (matches Intuit's requirement); it only clears our
  // own stored tokens, nothing sensitive is read or exposed.
  app.get('/api/quickbooks/disconnect-callback', async (_req, res) => {
    try {
      await storage.clearQuickBooksTokens();
    } catch (error) {
      console.error('Error handling QuickBooks disconnect callback:', error);
    }
    res.redirect('/settings?quickbooks=disconnected');
  });

  const httpServer = createServer(app);

  // Add WebSocket server for real-time updates
  const { WebSocketServer, WebSocket } = await import('ws');
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  
  // Store connected clients
  const clients = new Set<any>();
  
  wss.on('connection', (ws, req: any) => {
    // Reject connections without a session cookie. Express session middleware
    // does not run for WS upgrades, so we check cookie presence as a basic guard.
    // Full session validation is handled by the session store on each HTTP request.
    const cookieHeader = req.headers.cookie || '';
    if (!cookieHeader.includes('connect.sid=')) {
      ws.close(1008, 'Unauthorized');
      return;
    }

    console.log('WebSocket client connected');
    clients.add(ws);

    // Read the session so updates are only pushed to clients working in the same company.
    // Switching company reloads the page, which opens a new connection.
    if (sessionMiddleware) {
      sessionMiddleware(req, {} as any, () => {
        (ws as any).companyId = req.session?.activeCompanyId;
      });
    }

    // Send deploy ID so clients can detect restarts
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'server_hello', deployId: DEPLOY_ID }));
    }

    ws.on('close', () => {
      console.log('WebSocket client disconnected');
      clients.delete(ws);
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      clients.delete(ws);
    });
  });
  
  // Function to broadcast updates to connected clients. When called while handling a
  // company's data (the usual case), only clients in that company receive it.
  const broadcast = (data: any) => {
    const companyId = maybeCompanyId();
    const message = JSON.stringify(data);
    clients.forEach((client) => {
      if (client.readyState !== WebSocket.OPEN) return;
      if (companyId !== undefined && client.companyId !== companyId) return;
      client.send(message);
    });
  };
  
  // Store broadcast function globally for use in other modules
  (global as any).broadcast = broadcast;
  
  // Global error handler (should be last middleware)
  app.use(ErrorLogger.errorMiddleware());
  
  // Final catch-all error handler
  app.use((err: any, req: Request, res: Response, next: any) => {
    const statusCode = err.statusCode || err.status || 500;
    const message = err.message || 'Internal Server Error';
    
    // Log the error if not already logged
    ErrorLogger.logError(err, (req as any).user?.id, (req as any).user?.email, req.originalUrl, {
      endpoint: req.path,
      method: req.method,
      statusCode,
      requestBody: req.body,
      queryParams: req.query,
      headers: req.headers,
      userAgent: req.headers['user-agent'] as string,
      ip: getClientIp(req),
    }).catch(console.error);

    res.status(statusCode).json({
      message,
      error: process.env.NODE_ENV === 'development' ? err.stack : undefined,
      timestamp: new Date().toISOString(),
      path: req.originalUrl
    });
  });

  return httpServer;
}