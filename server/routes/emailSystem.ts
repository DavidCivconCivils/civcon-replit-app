// Email queue, email logs, error logs and system logs.
import { type Express } from "express";
import { storage } from "../storage";
import { isAuthenticated } from "../auth";
import { z } from "zod";
import ErrorLogger, { redact } from "../errorLogger";
import { can, requirePermission } from "../permissions";

export function registerEmailSystemRoutes(app: Express) {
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
      
      const { emailQueueService } = await import('../emailQueue');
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
  app.post('/api/email-queue/:id(\\d+)/retry', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'email_queue.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid queue ID" });
      }
      
      const { emailQueueService } = await import('../emailQueue');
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
  app.delete('/api/email-queue/:id(\\d+)', isAuthenticated, async (req: any, res) => {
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
      
      const { emailQueueService } = await import('../emailQueue');
      // Trigger immediate processing (processQueue is internal; invoke via dynamic access)
      setImmediate(() => emailQueueService.processQueue());
      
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
      
      const { emailQueueService } = await import('../emailQueue');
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
  app.get('/api/email-logs/:type/:entityId', isAuthenticated, requirePermission('email_logs.view'), async (req: any, res) => {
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
  // What the browser may report about a client-side error.
  const clientErrorLogSchema = z.object({
    errorType: z.string().trim().min(1).max(100),
    errorMessage: z.string().max(5000),
    errorStack: z.string().max(20000).nullable().optional(),
    errorDetails: z.unknown().optional(),
    url: z.string().max(2000).nullable().optional(),
    userAgent: z.string().max(1000).nullable().optional(),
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
        // Drop expired buckets so the map doesn't grow without bound.
        if (errorLogCounts.size > 1000) {
          errorLogCounts.forEach((b, key) => { if (b.resetAt <= now) errorLogCounts.delete(key); });
        }
      }

      const parsed = clientErrorLogSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Invalid error log" });
      }
      const errorLog = await storage.createErrorLog({
        ...parsed.data,
        errorDetails: redact(parsed.data.errorDetails ?? null) as any,
        userId: req.user?.id || null,
        userEmail: req.user?.email || null,
      });
      res.status(201).json({ id: errorLog.id });
    } catch (error) {
      console.error("Error creating error log:", error);
      res.status(500).json({ message: "Failed to create error log" });
    }
  });
  // System Logs routes - for tracking user activity
  app.get('/api/system-logs', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'system_logs.view'))) {
        return res.status(403).json({ message: "Only admin and finance users can view system logs" });
      }

      const { limit, offset, userId, action, entityType, startDate, endDate } = req.query;
      const asDate = (value: unknown) => {
        if (!value) return undefined;
        const d = new Date(String(value));
        return isNaN(d.getTime()) ? null : d;
      };
      const start = asDate(startDate);
      const end = asDate(endDate);
      if (start === null || end === null) {
        return res.status(400).json({ message: "Invalid date filter" });
      }

      const options: any = {};
      if (limit) options.limit = Math.min(500, Math.max(1, parseInt(limit as string) || 100));
      if (offset) options.offset = Math.max(0, parseInt(offset as string) || 0);
      if (userId) options.userId = String(userId);
      if (action) options.action = String(action);
      if (entityType) options.entityType = String(entityType);
      if (start) options.startDate = start;
      if (end) options.endDate = end;

      const result = await storage.getSystemLogs(options);
      res.json(result);
    } catch (error) {
      console.error("Error fetching system logs:", error);
      res.status(500).json({ message: "Failed to fetch system logs" });
    }
  });
}
