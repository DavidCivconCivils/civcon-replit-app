import { type Express, type Request, type Response } from "express";
import { createServer, type Server } from "http";
import { storage, NotInCompanyError, InUseError } from "./storage";
import { setupAuth, isAuthenticated, sessionMiddleware } from "./auth";
import { ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { isUniqueViolation } from "./dbTransaction";
import ErrorLogger from "./errorLogger";
import { registerCompanyRoutes, getUserCompanySummaries } from "./companies";
import { maybeCompanyId } from "./companyContext";
import { DEPLOY_ID } from "./routes/shared";
import { registerRequisitionStatusRoutes } from "./routes/requisitionStatus";
import { registerRequisitionDocumentsRoutes } from "./routes/requisitionDocuments";
import { registerPurchaseOrderEmailsRoutes } from "./routes/purchaseOrderEmails";
import { registerPurchaseOrderActionsRoutes } from "./routes/purchaseOrderActions";
import { registerChangelogEmailsRoutes } from "./routes/changelogEmails";
import { registerSupplierCatalogRoutes } from "./routes/supplierCatalog";
import { registerAdminRoutes } from "./routes/admin";
import { registerProjectsRoutes } from "./routes/projects";
import { registerSuppliersRoutes } from "./routes/suppliers";
import { registerSubcontractorsRoutes } from "./routes/subcontractors";
import { registerRequisitionsRoutes } from "./routes/requisitions";
import { registerReadyForPoRoutes } from "./routes/readyForPo";
import { registerTurnaroundRoutes } from "./routes/turnaround";
import { registerPurchaseOrdersRoutes } from "./routes/purchaseOrders";
import { registerPurchaseOrderExportRoutes } from "./routes/purchaseOrderExport";
import { registerChangelogsRoutes } from "./routes/changelogs";
import { registerTrainingRoutes } from "./routes/training";
import { registerReportsRoutes } from "./routes/reports";
import { registerEmailSystemRoutes } from "./routes/emailSystem";
import { registerEmergencyPosRoutes } from "./routes/emergencyPos";
import { registerNotificationsRoutes } from "./routes/notifications";
import { registerTrackingRoutes } from "./routes/tracking";
import { registerFleetRoutes } from "./routes/fleet";
import { registerComplianceRoutes } from "./routes/compliance";
import { registerLegalRoutes } from "./routes/legal";
import { registerQuickBooksRoutes } from "./routes/quickbooks";
import { registerQuickBooksListRoutes } from "./routes/quickbooksLists";
import { registerSettingsRoutes } from "./routes/settings";
import { registerIssueRoutes } from "./routes/issues";
import { registerCompanyLogoRoutes } from "./companyLogo";
import { registerAppUpdateRoutes } from "./appUpdates";
import { registerOutstandingRoutes, invalidateOutstanding } from "./outstanding";
import { getBuildInfo } from "./buildInfo";

export async function registerRoutes(app: Express): Promise<Server> {

  // Add error logging middleware before all routes
  app.use(ErrorLogger.responseLogger());
  
  // Public legal pages (no sign-in)
  registerLegalRoutes(app);

  // Auth middleware
  await setupAuth(app);

  // Company selection, switching and admin management
  registerCompanyRoutes(app, isAuthenticated);
  registerCompanyLogoRoutes(app, isAuthenticated);
  registerAppUpdateRoutes(app, isAuthenticated);
  registerOutstandingRoutes(app, isAuthenticated);
  registerRequisitionStatusRoutes(app);
  registerRequisitionDocumentsRoutes(app);
  registerPurchaseOrderEmailsRoutes(app);
  registerPurchaseOrderActionsRoutes(app);
  registerChangelogEmailsRoutes(app);
  registerSupplierCatalogRoutes(app);
  registerAdminRoutes(app);
  registerProjectsRoutes(app);
  registerSuppliersRoutes(app);
  registerSubcontractorsRoutes(app);
  registerReadyForPoRoutes(app);
  registerTurnaroundRoutes(app);
  registerRequisitionsRoutes(app);
  registerPurchaseOrdersRoutes(app);
  registerPurchaseOrderExportRoutes(app);
  registerChangelogsRoutes(app);
  registerTrainingRoutes(app);
  registerReportsRoutes(app);
  registerEmailSystemRoutes(app);
  registerEmergencyPosRoutes(app);
  registerNotificationsRoutes(app);
  registerTrackingRoutes(app);
  registerFleetRoutes(app);
  registerComplianceRoutes(app);
  registerSettingsRoutes(app);
  registerIssueRoutes(app);
  registerQuickBooksRoutes(app);
  registerQuickBooksListRoutes(app);

  const httpServer = createServer(app);

  // Add WebSocket server for real-time updates
  const { WebSocketServer, WebSocket } = await import('ws');
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  
  // Store connected clients
  const clients = new Set<any>();
  
  // Express middleware doesn't run for WebSocket upgrades, so the session is read
  // here: only signed-in, active users with access to their active company may
  // listen, and only to that company's updates.
  wss.on('connection', (ws, req: any) => {
    const origin = req.headers.origin;
    if (origin) {
      try {
        if (new URL(origin).host !== req.headers.host) {
          ws.close(1008, 'Unauthorized');
          return;
        }
      } catch {
        ws.close(1008, 'Unauthorized');
        return;
      }
    }
    if (!sessionMiddleware) {
      ws.close(1011, 'Unavailable');
      return;
    }

    sessionMiddleware(req, {} as any, async () => {
      try {
        const userId = req.session?.passport?.user;
        const companyId = req.session?.activeCompanyId;
        const user = userId ? await storage.getUser(String(userId)) : undefined;
        const companies = user && user.isActive !== false ? await getUserCompanySummaries(user.id) : [];
        if (!user || !companies.some(c => c.id === companyId)) {
          ws.close(1008, 'Unauthorized');
          return;
        }
        (ws as any).userId = user.id;
        (ws as any).companyId = companyId;
        clients.add(ws);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'server_hello', deployId: DEPLOY_ID, buildId: getBuildInfo().buildId }));
        }
      } catch (error) {
        console.error('WebSocket authentication failed:', error);
        ws.close(1011, 'Error');
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      clients.delete(ws);
    });
  });
  
  // Sends an update to the clients of the company being worked on. Updates raised
  // outside any company are dropped rather than sent to everyone; a notification
  // only goes to the user it is for.
  const broadcast = (data: any) => {
    // A requisition or PO moved: outstanding counts are out of date.
    if (typeof data?.type === 'string' && /^(requisition|purchase_order)_/.test(data.type)) invalidateOutstanding();
    const companyId = maybeCompanyId();
    if (companyId === undefined) return;
    const targetUserId = data?.type === 'notification_created' ? data?.data?.userId : undefined;
    const message = JSON.stringify(data);
    clients.forEach((client) => {
      if (client.readyState !== WebSocket.OPEN) return;
      if (client.companyId !== companyId) return;
      if (targetUserId && client.userId !== targetUserId) return;
      client.send(message);
    });
  };
  
  // Store broadcast function globally for use in other modules
  (global as any).broadcast = broadcast;
  // App-wide messages (e.g. a forced update) go to every signed-in tab, whatever its company.
  (global as any).broadcastAll = (data: any) => {
    const message = JSON.stringify(data);
    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) client.send(message);
    });
  };
  
  // Global error handler (should be last middleware)
  app.use(ErrorLogger.errorMiddleware());
  
  // Final catch-all error handler. ErrorLogger.errorMiddleware has already logged it.
  app.use((err: any, req: Request, res: Response, next: any) => {
    if (res.headersSent) return next(err);
    if (err instanceof ZodError) {
      return res.status(400).json({ message: fromZodError(err).message });
    }
    if (err instanceof NotInCompanyError) {
      return res.status(400).json({ message: err.message });
    }
    if (err instanceof InUseError) {
      return res.status(409).json({ message: err.message });
    }
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: 'That record already exists' });
    }
    const statusCode = err.statusCode || err.status || 500;
    // Server errors can carry SQL or internal details, so only client errors keep their message.
    const message = statusCode >= 500 ? 'Internal Server Error' : (err.message || 'Request failed');
    res.status(statusCode).json({
      message,
      error: process.env.NODE_ENV === 'development' ? err.stack : undefined,
      timestamp: new Date().toISOString(),
      path: req.originalUrl
    });
  });

  return httpServer;
}
