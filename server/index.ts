import express, { type Request, Response, NextFunction } from "express";
import compression from "compression";
import { registerRoutes } from "./routes";
// Daily schedulers are now triggered via authenticated cron endpoints
// (POST /api/internal/cron/compliance-reminders, /api/internal/cron/dvsa-refresh)
// so the web container can idle out on Replit Autoscale.
// MOT + training matrix additionally refresh in-process daily (see dailyRefresh.ts)
// so they stay current even if the external cron isn't firing.
import { startDailyRefresh } from "./dailyRefresh";
import { startOutstandingJobs } from "./outstandingJobs";
import { ensureTables, ensureCompaniesSchema, ensureCatchUpSchema, ensureEmergencyLimitDefault, describePgError } from "./ensureTables";
import { setupVite, serveStatic, log } from "./vite";
import { validateSecurityEnvironment, addSecurityHeaders } from './config/security';

// Global safety nets: any unhandled rejection/exception during the async boot
// IIFE would otherwise produce no visible log, leaving the Replit workflow to
// time out silently ("artifact encountered an error"). Make them loud.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});
// After an uncaught exception the process state is unknown; exit so the platform restarts it.
process.on('uncaughtException', (err) => {
  console.error('FATAL uncaughtException:', err);
  process.exit(1);
});

const app = express();

// Configure Express to trust the first proxy (Replit's infrastructure)
// This makes req.ip return the real client IP from X-Forwarded-For securely
// SECURITY: Must be set BEFORE any routes to prevent IP spoofing attacks
// Value of 1 means "trust first proxy only" - revisit if infrastructure changes
app.set("trust proxy", 1);

// gzip compression for the client bundle and JSON responses.
app.use(compression());

// Card/ticket imports can carry a few thousand rows, more than the 100kb default.
app.use('/api/training/import', express.json({ limit: '5mb' }));
app.use(express.json());
// The app only sends JSON. Not parsing form bodies means a cross-site HTML form
// can't deliver data to the API, and changing requests from another origin are refused.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    let sameHost = false;
    try {
      sameHost = new URL(origin).host === req.headers.host;
    } catch {
      sameHost = false;
    }
    if (!sameHost) return res.status(403).json({ message: "Cross-site request refused" });
  }
  next();
});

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
      // Response bodies hold business and personal data, so they're only logged in development.
      if (capturedJsonResponse && process.env.NODE_ENV !== 'production') {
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

  app.use(addSecurityHeaders);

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
  
  // Schema first: the email queue starts processing as soon as it is imported.
  console.log('[boot] ensuring settings tables exist...');
  await ensureTables();
  try {
    await ensureCompaniesSchema();
    await ensureCatchUpSchema();
    await ensureEmergencyLimitDefault();
  } catch (error) {
    // Root cause first, on one line: the full error below starts with the whole query text.
    console.error(`CRITICAL: schema migration failed — the app can't start without it. Cause: ${describePgError(error)}`);
    console.error(error);
    process.exit(1);
  }

  // Initialize email queue service
  console.log('[boot] importing email queue service...');
  const { emailQueueService } = await import("./emailQueue");
  emailQueueService.start();
  console.log("Email queue service initialized");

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

    if (res.headersSent) return;
    res.status(status).json({ message });
    console.error(err);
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
    startOutstandingJobs();
    // Write release notes for this build's commits; failures only get logged.
    import("./changelogSync")
      .then(({ syncChangelogFromCommits }) => syncChangelogFromCommits())
      .then((r) => r.created + r.updated > 0 && console.log(`[changelog] ${r.created} added, ${r.updated} updated`))
      .catch((e) => console.error("[changelog] startup sync failed:", e));
  });

})().catch((err) => {
  console.error('FATAL: application failed to start:', err);
  process.exit(1);
});
