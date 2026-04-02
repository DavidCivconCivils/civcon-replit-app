import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import * as crypto from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { User as SelectUser } from "@shared/schema";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";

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
  
  app.use(session(sessionSettings));
  
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy({ usernameField: 'email' }, async (email, password, done) => {
      try {
        const user = await storage.getUserByEmail(email);
        if (!user || !(await comparePasswords(password, user.password))) {
          return done(null, false, { message: "Invalid email or password" });
        }
        if (!user.isActive) {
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
      if (!user.isActive) return done(null, false); // Reject sessions for deactivated accounts
      return done(null, user);
    } catch (error) {
      console.error('Error during deserialization:', error);
      return done(error);
    }
  });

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
    console.log("Login attempt for:", req.body.email);
    
    passport.authenticate("local", (err: any, user: any, info: any) => {
      if (err) {
        console.error("Authentication error:", err);
        return next(err);
      }
      
      if (!user) {
        console.log("Authentication failed:", info?.message);
        return res.status(401).json({ message: info?.message || "Authentication failed" });
      }
      
      console.log("User authenticated successfully:", user.id);
      
      req.login(user, async (err) => {
        if (err) {
          console.error("Login error:", err);
          return next(err);
        }
        
        // Update last login time and log the login event
        const loginTime = new Date();
        try {
          await storage.updateUser(user.id, { lastLoginAt: loginTime });
          
          // Log the login to system logs
          await storage.createSystemLog({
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
          });
        } catch (error) {
          console.error("Error updating last login time:", error);
          // Don't fail login if this fails
        }
        
        console.log("User logged in, session established");
        console.log("Session ID:", req.sessionID);
        console.log("Session data:", req.session);
        
        // Don't send password back to client — include updated lastLoginAt
        const { password, ...userWithoutPassword } = { ...user, lastLoginAt: loginTime };
        res.json(userWithoutPassword);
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
  
  // Debug endpoint to create a test user
  app.post("/api/create-test-user", async (req, res) => {
    try {
      // Check if we already have a test user
      const existingUser = await storage.getUserByEmail("test@example.com");
      if (existingUser) {
        return res.json({ message: "Test user already exists", user: { email: existingUser.email } });
      }
      
      // Create a test user if not exists
      const hashedPassword = await hashPassword("password123");
      const id = crypto.randomUUID();
      
      const user = await storage.createUser({
        id,
        email: "test@example.com",
        password: hashedPassword,
        firstName: "Test",
        lastName: "User",
        role: "admin"
      });
      
      const { password, ...userWithoutPassword } = user;
      res.status(201).json({
        message: "Test user created successfully",
        user: userWithoutPassword
      });
    } catch (error) {
      console.error("Error creating test user:", error);
      res.status(500).json({ message: "Failed to create test user" });
    }
  });
  
  // Password reset endpoint
  app.post("/api/reset-password", async (req, res) => {
    try {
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
}

export const isAuthenticated = (req: any, res: any, next: any) => {
  if (req.isAuthenticated()) {
    return next();
  }
  
  res.status(401).json({ message: "Unauthorized" });
};