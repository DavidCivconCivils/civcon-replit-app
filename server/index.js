import express from "express";
import { registerRoutes } from "./routes";
// Daily schedulers are now triggered via authenticated cron endpoints
// (POST /api/internal/cron/compliance-reminders, /api/internal/cron/dvsa-refresh)
// so the web container can idle out on Replit Autoscale.
import { setupVite, serveStatic, log } from "./vite";
import { EncryptionService } from './encryption';
import { validateApiSecurity, encryptSensitiveResponse } from './middleware/encryption';
import { validateSecurityEnvironment, addSecurityHeaders } from './config/security';
const app = express();
// Configure Express to trust the first proxy (Replit's infrastructure)
// This makes req.ip return the real client IP from X-Forwarded-For securely
// SECURITY: Must be set BEFORE any routes to prevent IP spoofing attacks
// Value of 1 means "trust first proxy only" - revisit if infrastructure changes
app.set("trust proxy", 1);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => {
    const start = Date.now();
    const path = req.path;
    let capturedJsonResponse = undefined;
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
    // Validate all security environment variables first
    try {
        validateSecurityEnvironment();
    }
    catch (error) {
        console.error("CRITICAL: Security validation failed:", error);
        process.exit(1);
    }
    // Initialize encryption service for security
    try {
        EncryptionService.initialize();
        console.log("Encryption service initialized successfully");
    }
    catch (error) {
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
    app.use((req, res, next) => {
        if (req.path.startsWith('/@vite/') ||
            req.path.startsWith('/@react-refresh') ||
            req.path.startsWith('/@fs/')) {
            res.setHeader('Cache-Control', 'no-store');
        }
        next();
    });
    // Initialize email queue service
    await import("./emailQueue");
    console.log("Email queue service initialized");
    const server = await registerRoutes(app);
    app.use((err, _req, res, _next) => {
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
        await setupVite(app, server);
    }
    else {
        serveStatic(app);
    }
    // ALWAYS serve the app on port 5000
    // this serves both the API and the client.
    // It is the only port that is not firewalled.
    const port = 5000;
    server.listen({
        port,
        host: "0.0.0.0",
        reusePort: true,
    }, () => {
        log(`serving on port ${port}`);
    });
})();
