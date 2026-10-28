import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
// Daily schedulers are now triggered via authenticated cron endpoints
// (POST /api/internal/cron/compliance-reminders, /api/internal/cron/dvsa-refresh)
// so the web container can idle out on Replit Autoscale.
// MOT + training matrix additionally refresh in-process daily (see dailyRefresh.ts)
// so they stay current even if the external cron isn't firing.
import { startDailyRefresh } from "./dailyRefresh";
import { ensureTables, ensureCompaniesSchema } from "./ensureTables";
import { setupVite, serveStatic, log } from "./vite";
import { EncryptionService } from './encryption';
import { validateApiSecurity, encryptSensitiveResponse } from './middleware/encryption';
import { validateSecurityEnvironment, addSecurityHeaders } from './config/security';

// Global safety nets: any unhandled rejection/exception during the async boot
// IIFE would otherwise produce no visible log, leaving the Replit workflow to
// time out silently ("artifact encountered an error"). Make them loud.
process.on('unhandledRejection', (reason) => {
  console.error('FATAL unhandledRejection during boot:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('FATAL uncaughtException during boot:', err);
});

const app = express();

// Configure Express to trust the first proxy (Replit's infrastructure)
// This makes req.ip return the real client IP from X-Forwarded-For securely
// SECURITY: Must be set BEFORE any routes to prevent IP spoofing attacks
// Value of 1 means "trust first proxy only" - revisit if infrastructure changes
app.set("trust proxy", 1);

// Card/ticket imports can carry a few thousand rows, more than the 100kb default.
app.use('/api/training/import', express.json({ limit: '5mb' }));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  console.log('[boot] starting application bootstrap');

  // Validate all security environment variables first
  console.log('[boot] validating security environment...');
  try {
    validateSecurityEnvironment();
  } catch (error) {
    console.error("CRITICAL: Security validation failed:", error);
    process.exit(1);
  }

  // Initialize encryption service for security
  console.log('[boot] initializing encryption service...');
  try {
    EncryptionService.initialize();
    console.log("Encryption service initialized successfully");
  } catch (error) {
    console.error("CRITICAL: Failed to initialize encryption service:", error);
    process.exit(1);
  }

  // Add comprehensive security middleware
  app.use(addSecurityHeaders);
  app.use(validateApiSecurity);
  app.use(encryptSensitiveResponse);

  // Prevent browser from caching Vite's internal dev-mode modules.
  // Without this, stale cached versions of /@vite/client and /@react-refresh
  // survive server restarts and cause "does not provide export" module errors.
  app.use((req: any, res: any, next: any) => {
    if (
      req.path.startsWith('/@vite/') ||
      req.path.startsWith('/@react-refresh') ||
      req.path.startsWith('/@fs/')
    ) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });
  
  // Initialize email queue service
  console.log('[boot] importing email queue service...');
  await import("./emailQueue");
  console.log("Email queue service initialized");

  console.log('[boot] ensuring settings tables exist...');
  await ensureTables();
  try {
    await ensureCompaniesSchema();
  } catch (error) {
    console.error("CRITICAL: multi-company migration failed — the app can't start without it:", error);
    process.exit(1);
  }

  console.log('[boot] registering routes...');
  const server = await registerRoutes(app);
  console.log('[boot] routes registered');

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    // For server errors, send a generic message to avoid leaking internal details.
    // Client errors (4xx) may include the original message as they are user-facing.
    const message = status >= 500
      ? "Internal Server Error"
      : (err.message || "Internal Server Error");

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    console.log('[boot] setting up Vite dev server...');
    await setupVite(app, server);
    console.log('[boot] Vite dev server ready');
  } else {
    console.log('[boot] serving static client build...');
    serveStatic(app);
  }

  // ALWAYS serve the app on port 5000
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = 5000;
  console.log('[boot] binding HTTP server to port 5000...');
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: process.platform !== "win32",
  }, () => {
    log(`serving on port ${port}`);
    startDailyRefresh();
  });

})();
