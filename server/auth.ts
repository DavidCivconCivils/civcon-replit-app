import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import * as crypto from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { can } from "./permissions";
import { User as SelectUser } from "@shared/schema";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";
import rateLimit from "express-rate-limit";
import { sendEmail } from "./email";
import type { RequestHandler } from "express";
import { companyContextMiddleware, getUserCompanySummaries, getDefaultCompanyId, addUserToCompany } from "./companies";
import { runWithCompany } from "./companyContext";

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
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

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
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL?.includes('neon') ? { rejectUnauthorized: false } : undefined
  });

  // Use PostgreSQL-backed session store for persistent sessions
  const PgStore = connectPgSimple(session);
  
  const sessionSettings: session.SessionOptions = {
    secret: process.env.JWT_SECRET,
    resave: false,
    saveUninitialized: false,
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
      maxAge: 7 * 24 * 60 * 60 * 1000 // 1 week
    }
  };

  app.set("trust proxy", 1);
  
  sessionMiddleware = session(sessionSettings);
  app.use(sessionMiddleware);
  
  app.use(passport.initialize());
  app.use(passport.session());

  // Every authenticated request runs inside its active company's data scope.
  app.use(companyContextMiddleware);

  passport.use(
    new LocalStrategy({ usernameField: 'email' }, async (email, password, done) => {
      try {
        const user = await storage.getUserByEmail(email);
        if (!user || !(await comparePasswords(password, user.password))) {
          return done(null, false, { message: "Invalid email or password" });
        }
        if (user.isActive === false) {
          return done(null, false, { message: "Account is inactive. Please contact an administrator." });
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

  app.post("/api/register", async (req, res, next) => {
    try {
      const { email, password, firstName, lastName } = req.body;
      
      if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
      }
      
      // Check if email already exists
      const existingUser = await storage.getUserByEmail(email);
      if (existingUser) {
        return res.status(400).json({ message: "Email already in use" });
      }

      // Create user with hashed password
      const hashedPassword = await hashPassword(password);
      // Generate a unique ID
      const id = crypto.randomUUID();
      
      const user = await storage.createUser({
        id,
        email,
        password: hashedPassword,
        firstName,
        lastName,
        role: "requester", // Default role
      });

      // Self-registered users start with access to the main company; admins can change this.
      const defaultCompanyId = await getDefaultCompanyId();
      if (defaultCompanyId) await addUserToCompany(user.id, defaultCompanyId);

      // Log the user in automatically
      req.login(user, (err) => {
        if (err) return next(err);
        // Don't send password back to client
        const { password, ...userWithoutPassword } = user;
        res.status(201).json(userWithoutPassword);
      });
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
        return res.status(401).json({ message: info?.message || "Authentication failed" });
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

      const { email, newPassword } = req.body;

      if (!email || !newPassword) {
        return res.status(400).json({ message: "Email and new password are required" });
      }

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

      res.status(200).json({ message: "Password reset successful" });
    } catch (error) {
      console.error("Password reset error:", error);
      res.status(500).json({ message: "Password reset failed" });
    }
  });

  // ===== Self-service password reset (email link) =====
  const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
  const hashResetToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");

  // Step 1: request a reset link. Always responds 200 so we never reveal whether an email exists.
  app.post("/api/forgot-password", async (req, res) => {
    try {
      const { email } = req.body;
      const genericResponse = { message: "If that email is registered, a reset link has been sent." };

      if (!email || typeof email !== "string") {
        return res.status(400).json({ message: "Email is required" });
      }

      const user = await storage.getUserByEmailCaseInsensitive(email.trim());
      // Only send to active accounts; silently no-op otherwise
      if (!user || user.isActive === false) {
        console.log(`[forgot-password] no active account for "${email.trim()}" — no email sent`);
        return res.status(200).json(genericResponse);
      }
      if (!user.email) {
        console.log(`[forgot-password] user ${user.id} has no email on file — no email sent`);
        return res.status(200).json(genericResponse);
      }
      console.log(`[forgot-password] queuing reset email for ${user.email}`);

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashResetToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
      await storage.createPasswordResetToken(user.id, tokenHash, expiresAt);

      const baseUrl = `${req.protocol}://${req.get("host")}`;
      const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;

      // Fire-and-forget via the email queue so the API responds immediately
      sendEmail({
        to: user.email!,
        subject: "Reset your Civcon Office password",
        text: `Hello ${user.firstName || ""},\n\nWe received a request to reset your password. Use the link below within 1 hour:\n\n${resetUrl}\n\nIf you didn't request this, you can safely ignore this email — your password won't change.\n\nCivcon Office`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #1f2937;">
            <h2 style="color: #111827;">Reset your password</h2>
            <p>Hello ${user.firstName ? String(user.firstName).replace(/[<>]/g, "") : "there"},</p>
            <p>We received a request to reset your Civcon Office password. Click the button below to choose a new one. This link expires in <strong>1 hour</strong>.</p>
            <p style="text-align: center; margin: 28px 0;">
              <a href="${resetUrl}" style="background: #2563eb; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">Reset Password</a>
            </p>
            <p style="font-size: 13px; color: #6b7280;">If the button doesn't work, paste this link into your browser:<br><a href="${resetUrl}">${resetUrl}</a></p>
            <p style="font-size: 13px; color: #6b7280;">If you didn't request this, you can safely ignore this email — your password won't change.</p>
          </div>`,
        emailType: "password_reset",
      })
        .then((r) => console.log(`[forgot-password] email queue result:`, r?.success ? `queued (id ${r.queueId})` : `FAILED`, r?.error || ""))
        .catch((err) => console.error("[forgot-password] Failed to queue reset email:", err));

      return res.status(200).json(genericResponse);
    } catch (error) {
      console.error("Forgot-password error:", error);
      // Still return generic success to avoid leaking internal state
      return res.status(200).json({ message: "If that email is registered, a reset link has been sent." });
    }
  });

  // Step 2: confirm the reset with the token from the email and set a new password.
  app.post("/api/reset-password/confirm", async (req, res) => {
    try {
      const { token, newPassword } = req.body;

      if (!token || typeof token !== "string" || !newPassword || typeof newPassword !== "string") {
        return res.status(400).json({ message: "Token and new password are required" });
      }
      if (newPassword.length < 8) {
        return res.status(400).json({ message: "Password must be at least 8 characters" });
      }

      const record = await storage.getPasswordResetToken(hashResetToken(token));
      if (!record || record.usedAt || new Date(record.expiresAt) < new Date()) {
        return res.status(400).json({ message: "This reset link is invalid or has expired. Please request a new one." });
      }

      const hashedPassword = await hashPassword(newPassword);
      const updated = await storage.updateUserPassword(record.userId, hashedPassword);
      if (!updated) {
        return res.status(500).json({ message: "Failed to update password" });
      }

      // One-time use: mark used and clear any remaining tokens for this user
      await storage.markPasswordResetTokenUsed(record.id);
      await storage.deletePasswordResetTokensForUser(record.userId);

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