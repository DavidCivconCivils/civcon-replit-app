import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import * as crypto from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { can } from "./permissions";
import { sendEmail } from "./email";
import { getAppBaseUrl } from "./appUrl";
import { escapeHtml } from "./htmlEscape";
import { User as SelectUser } from "@shared/schema";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";
import { databaseSsl, databaseUrl } from "./db";
import rateLimit from "express-rate-limit";
import type { RequestHandler } from "express";
import { companyContextMiddleware, getUserCompanySummaries, getDefaultCompanyId, addUserToCompany } from "./companies";
import { runWithCompany } from "./companyContext";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";

declare global {
  namespace Express {
    interface User extends SelectUser {}
  }
}

const scryptAsync = promisify(scrypt);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function comparePasswords(supplied: string, stored: string) {
  const [hashed, salt] = stored.split(".");
  if (!hashed || !salt) return false;
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return hashedBuf.length === suppliedBuf.length && timingSafeEqual(hashedBuf, suppliedBuf);
}

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_PASSWORD_HASH = `${"0".repeat(128)}.${"0".repeat(32)}`;

const registrationSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address").max(255),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  firstName: z.string().trim().max(100).optional(),
  lastName: z.string().trim().max(100).optional(),
});

const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

const REGISTRATION_PENDING_MESSAGE =
  "Account created. An administrator must activate it before you can sign in.";

// Exposed so the WebSocket server can read the session (and its active company) on upgrade.
export let sessionMiddleware: RequestHandler | undefined;

export function setupAuth(app: Express) {
  // Validate JWT secret exists
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required for secure authentication');
  }

  // Create PostgreSQL pool for session storage
  // connect-pg-simple requires a traditional pg.Pool, not Neon's HTTP client
  const pgPool = new pg.Pool({
    connectionString: databaseUrl,
    ssl: databaseSsl()
  });

  pgPool.on('error', (err) => {
    console.error('[sessions] idle connection error (pool will reconnect):', err.message);
  });

  // Use PostgreSQL-backed session store for persistent sessions
  const PgStore = connectPgSimple(session);
  
  const sessionSettings: session.SessionOptions = {
    secret: process.env.JWT_SECRET,
    resave: false,
    saveUninitialized: false,
    // Each request extends the session, so it ends after a period without use
    // rather than a week after sign-in.
    rolling: true,
    store: new PgStore({
      pool: pgPool, // Use pg.Pool for session storage
      tableName: 'sessions', // Use the existing sessions table
      pruneSessionInterval: 86400 // prune expired entries every 24h (in seconds)
    }),
    cookie: {
      httpOnly: true,
      // In Replit environment, we need to enable secure cookies but also set sameSite to 'none'
      // to allow cross-site cookies when using the Replit domain
      secure: true,
      sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000 // 8 hours without activity
    }
  };

  app.set("trust proxy", 1);
  
  sessionMiddleware = session(sessionSettings);
  app.use(sessionMiddleware);
  
  app.use(passport.initialize());
  app.use(passport.session());

  // However active a session is (the app sends a heartbeat while open), it ends
  // SESSION_MAX_AGE_MS after sign-in, so a lost or stolen session can't live forever.
  app.use((req: any, res, next) => {
    if (!req.user || !req.session) return next();
    const issuedAt = req.session.issuedAt ?? (req.session.issuedAt = Date.now());
    if (Date.now() - issuedAt <= SESSION_MAX_AGE_MS) return next();
    req.logout(() => {
      req.session.destroy(() => {
        res.clearCookie("connect.sid");
        res.status(401).json({ message: "Your session has expired. Please sign in again." });
      });
    });
  });

  // Every authenticated request runs inside its active company's data scope.
  app.use(companyContextMiddleware);

  passport.use(
    new LocalStrategy({ usernameField: 'email' }, async (email, password, done) => {
      try {
        const user = await storage.getUserByEmail(email);
        const passwordOk = await comparePasswords(password, user?.password ?? DUMMY_PASSWORD_HASH);
        if (!user || !passwordOk) {
          return done(null, false, { message: "Invalid email or password" });
        }
        if (user.isActive === false) {
          return done(null, false, { message: "Your account isn't active yet. Please contact an administrator.", inactive: true } as any);
        }
        return done(null, user);
      } catch (error) {
        return done(error);
      }
    }),
  );

  passport.serializeUser((user: any, done) => {

    done(null, user.id);
  });
  
  passport.deserializeUser(async (id: any, done) => {
    try {
      const userId = String(id);
      const user = await storage.getUser(userId);
      if (!user) return done(null, false);
      if (user.isActive === false) return done(null, false); // Reject sessions for deactivated accounts
      return done(null, user);
    } catch (error) {
      console.error('Error during deserialization:', error);
      return done(error);
    }
  });

  // Rate limiting — 10 attempts per 15 minutes per IP on auth endpoints
  const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many attempts, please try again later." },
  });
  app.use(["/api/login", "/api/register", "/api/reset-password", "/api/forgot-password", "/api/reset-password/confirm"], authRateLimit);

  // Self-registration creates an inactive requester account; an administrator
  // activates it (and adjusts role/companies) before it can be used.
  app.post("/api/register", async (req, res) => {
    try {
      const parsed = registrationSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: fromZodError(parsed.error).message });
      }
      const { email, password, firstName, lastName } = parsed.data;

      // Same answer whether or not the email exists, so this can't be used to
      // discover who has an account.
      if (await storage.getUserByEmail(email)) {
        return res.status(201).json({ pendingApproval: true, message: REGISTRATION_PENDING_MESSAGE });
      }

      const user = await storage.createUser({
        id: crypto.randomUUID(),
        email,
        password: await hashPassword(password),
        firstName,
        lastName,
        role: "requester",
        isActive: false,
      });

      const defaultCompanyId = await getDefaultCompanyId();
      if (defaultCompanyId) {
        await addUserToCompany(user.id, defaultCompanyId);
        // Let the admins know there's an account waiting for them.
        try {
          await runWithCompany(defaultCompanyId, async () => {
            for (const admin of await storage.getUsersByRole('admin')) {
              await storage.createNotification({
                userId: admin.id,
                type: 'user_registered',
                title: 'New account awaiting activation',
                message: `${[firstName, lastName].filter(Boolean).join(' ') || email} registered and needs to be activated.`,
                actionUrl: '/users',
                isRead: false,
              });
            }
          });
        } catch (notifyError) {
          console.error("Error notifying admins of registration:", notifyError);
        }
      }

      res.status(201).json({ pendingApproval: true, message: REGISTRATION_PENDING_MESSAGE });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ message: "Registration failed" });
    }
  });

  app.post("/api/login", (req, res, next) => {
    passport.authenticate("local", async (err: any, user: any, info: any) => {
      if (err) {
        console.error("Authentication error:", err);
        return next(err);
      }

      if (!user) {
        return res.status(info?.inactive ? 403 : 401).json({ message: info?.message || "Authentication failed" });
      }

      // Work out which company this session is for before creating it.
      let companies;
      try {
        companies = await getUserCompanySummaries(user.id);
      } catch (error) {
        return next(error);
      }
      if (companies.length === 0) {
        return res.status(403).json({
          code: "NO_COMPANY_ACCESS",
          message: "Your account doesn't have access to any company. Please contact an administrator.",
        });
      }
      const requestedCompanyId = req.body?.companyId !== undefined && req.body?.companyId !== null && req.body?.companyId !== ""
        ? Number(req.body.companyId)
        : undefined;
      let activeCompany = companies[0];
      if (requestedCompanyId !== undefined) {
        const match = companies.find(c => c.id === requestedCompanyId);
        if (!match) {
          return res.status(403).json({
            code: "COMPANY_ACCESS_DENIED",
            message: "You don't have access to that company. Choose another company or contact an administrator.",
          });
        }
        activeCompany = match;
      }

      // Regenerate session before login to prevent session fixation attacks
      req.session.regenerate((err) => {
        if (err) {
          console.error("Session regeneration error:", err);
          return next(err);
        }

        req.login(user, async (err) => {
          if (err) {
            console.error("Login error:", err);
            return next(err);
          }

          req.session.activeCompanyId = activeCompany.id;
          req.session.issuedAt = Date.now();

          // Update last login time and log the login event
          const loginTime = new Date();
          try {
            await storage.updateUser(user.id, { lastLoginAt: loginTime });

            // Log the login to system logs
            await runWithCompany(activeCompany.id, () => storage.createSystemLog({
              userId: user.id,
              userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
              userEmail: user.email,
              action: 'login',
              entityType: 'session',
              details: {
                loginMethod: 'password',
                timestamp: new Date().toISOString()
              },
              ipAddress: req.ip || 'unknown',
              userAgent: req.headers['user-agent'] || undefined
            }));
          } catch (error) {
            console.error("Error updating last login time:", error);
          }

          // Don't send password back to client — include updated lastLoginAt
          const { password, ...userWithoutPassword } = { ...user, lastLoginAt: loginTime };
          res.json({ ...userWithoutPassword, activeCompanyId: activeCompany.id });
        });
      });
    })(req, res, next);
  });

  app.post("/api/logout", async (req: any, res, next) => {
    // Log the logout event before destroying the session
    if (req.user) {
      // Drop off the online list immediately
      await storage.updateUser(req.user.id, { lastSeenAt: null }).catch(() => {});
      try {
        await storage.createSystemLog({
          userId: req.user.id,
          userName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
          userEmail: req.user.email,
          action: 'logout',
          entityType: 'session',
          details: {
            timestamp: new Date().toISOString()
          },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined
        });
      } catch (error) {
        console.error("Error logging logout event:", error);
      }
    }
    
    req.logout((err: any) => {
      if (err) return next(err);
      
      // Destroy the session completely
      req.session.destroy((err: any) => {
        if (err) {
          console.error("Error destroying session:", err);
        }
        
        // Clear the cookie
        res.clearCookie("connect.sid");
        
        // Return success
        res.status(200).json({ success: true });
      });
    });
  });

  app.get("/api/user", (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ message: "Unauthorized" });
    // Don't send password back to client
    const { password, ...userWithoutPassword } = req.user as SelectUser;
    res.json(userWithoutPassword);
  });
  
  // Password reset — requires admin authentication
  app.post("/api/reset-password", isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'users.manage'))) {
        return res.status(403).json({ message: "Only admins can reset passwords" });
      }

      const parsed = z.object({
        email: z.string().trim().email(),
        newPassword: z.string().min(8, "Password must be at least 8 characters").max(200),
      }).safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: fromZodError(parsed.error).message });
      }
      const { email, newPassword } = parsed.data;

      // Find user by email
      const user = await storage.getUserByEmail(email);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Hash the new password
      const hashedPassword = await hashPassword(newPassword);

      // Update user's password
      const updatedUser = await storage.updateUserPassword(user.id, hashedPassword);

      if (!updatedUser) {
        return res.status(500).json({ message: "Failed to update password" });
      }

      // Signed-in devices must use the new password.
      if (user.id !== req.user.id) await storage.deleteUserSessions(user.id);

      res.status(200).json({ message: "Password reset successful" });
    } catch (error) {
      console.error("Password reset error:", error);
      res.status(500).json({ message: "Password reset failed" });
    }
  });

  // ===== Self-service password reset (email link) =====
  const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
  const hashResetToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");
  const genericForgotResponse = { message: "If that email is registered, a reset link has been sent." };

  // Step 1: request a reset link. Always responds 200 so we never reveal whether an email exists.
  app.post("/api/forgot-password", async (req, res) => {
    try {
      const parsed = z.object({ email: z.string().trim().min(1).max(255) }).safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Email is required" });
      }

      const user = await storage.getUserByEmailCaseInsensitive(parsed.data.email);
      // Only send to active accounts with an email; silently no-op otherwise
      if (!user || user.isActive === false || !user.email) {
        return res.status(200).json(genericForgotResponse);
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      await storage.createPasswordResetToken(user.id, hashResetToken(rawToken), new Date(Date.now() + RESET_TOKEN_TTL_MS));

      // The link is built from the configured app URL, never the request's Host header,
      // so a forged Host can't send the victim's token to another site.
      const resetUrl = `${getAppBaseUrl()}/reset-password?token=${rawToken}`;
      const safeUrl = escapeHtml(resetUrl);

      // Fire-and-forget via the email queue so the API responds immediately
      sendEmail({
        to: user.email,
        subject: "Reset your Civcon Office password",
        text: `Hello ${user.firstName || ""},\n\nWe received a request to reset your password. Use the link below within 1 hour:\n\n${resetUrl}\n\nIf you didn't request this, you can safely ignore this email — your password won't change.\n\nCivcon Office`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #1f2937;">
            <h2 style="color: #111827;">Reset your password</h2>
            <p>Hello ${user.firstName ? escapeHtml(String(user.firstName)) : "there"},</p>
            <p>We received a request to reset your Civcon Office password. Click the button below to choose a new one. This link expires in <strong>1 hour</strong>.</p>
            <p style="text-align: center; margin: 28px 0;">
              <a href="${safeUrl}" style="background: #2563eb; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">Reset Password</a>
            </p>
            <p style="font-size: 13px; color: #6b7280;">If the button doesn't work, paste this link into your browser:<br><a href="${safeUrl}">${safeUrl}</a></p>
            <p style="font-size: 13px; color: #6b7280;">If you didn't request this, you can safely ignore this email — your password won't change.</p>
          </div>`,
        emailType: "password_reset",
      }).catch((err) => console.error("[forgot-password] Failed to queue reset email:", err));

      return res.status(200).json(genericForgotResponse);
    } catch (error) {
      console.error("Forgot-password error:", error);
      // Still return generic success to avoid leaking internal state
      return res.status(200).json(genericForgotResponse);
    }
  });

  // Step 2: confirm the reset with the token from the email and set a new password.
  app.post("/api/reset-password/confirm", async (req, res) => {
    try {
      const parsed = z.object({
        token: z.string().min(1).max(200),
        newPassword: z.string().min(8, "Password must be at least 8 characters").max(200),
      }).safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: fromZodError(parsed.error).message });
      }

      // Claimed atomically, so a token works exactly once even if two requests race.
      const record = await storage.consumePasswordResetToken(hashResetToken(parsed.data.token));
      if (!record) {
        return res.status(400).json({ message: "This reset link is invalid or has expired. Please request a new one." });
      }

      const updated = await storage.updateUserPassword(record.userId, await hashPassword(parsed.data.newPassword));
      if (!updated) {
        return res.status(500).json({ message: "Failed to update password" });
      }

      // Clear any remaining tokens and sign out every device using the old password.
      await storage.deletePasswordResetTokensForUser(record.userId);
      await storage.deleteUserSessions(record.userId);

      return res.status(200).json({ message: "Password reset successful. You can now log in." });
    } catch (error) {
      console.error("Reset-password confirm error:", error);
      return res.status(500).json({ message: "Password reset failed" });
    }
  });
}

export const isAuthenticated = (req: any, res: any, next: any) => {
  if (req.isAuthenticated()) {
    return next();
  }
  
  res.status(401).json({ message: "Unauthorized" });
};