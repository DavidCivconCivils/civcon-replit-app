import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
import session from "express-session";
import { storage } from "./storage";
import { User as SelectUser } from "@shared/schema";
import MemoryStore from "memorystore";
import { hashPasswordSecure, verifyPasswordSecure, decryptEmail } from "./encryption";
import { logSecurityEvent } from "./securityMiddleware";
import * as crypto from "crypto";

declare global {
  namespace Express {
    interface User extends SelectUser {}
  }
}

// Legacy password support - will be migrated
async function comparePasswordsLegacy(supplied: string, stored: string): Promise<boolean> {
  try {
    const [hashed, salt] = stored.split(".");
    const hashedBuf = Buffer.from(hashed, "hex");
    const suppliedBuf = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(supplied, salt, 64, (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      });
    });
    return crypto.timingSafeEqual(hashedBuf, suppliedBuf);
  } catch {
    return false;
  }
}

// Enhanced password hashing (exported for user creation)
export const hashPassword = hashPasswordSecure;

// Rate limiting for login attempts
const loginAttempts = new Map<string, { count: number; lastAttempt: number }>();
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION = 15 * 60 * 1000; // 15 minutes

function isRateLimited(ip: string): boolean {
  const attempts = loginAttempts.get(ip);
  if (!attempts) return false;
  
  if (Date.now() - attempts.lastAttempt > LOCKOUT_DURATION) {
    loginAttempts.delete(ip);
    return false;
  }
  
  return attempts.count >= MAX_LOGIN_ATTEMPTS;
}

function recordLoginAttempt(ip: string, success: boolean) {
  if (success) {
    loginAttempts.delete(ip);
    return;
  }
  
  const attempts = loginAttempts.get(ip) || { count: 0, lastAttempt: 0 };
  attempts.count++;
  attempts.lastAttempt = Date.now();
  loginAttempts.set(ip, attempts);
}

export function setupAuth(app: Express) {
  const MemStore = MemoryStore(session);
  
  if (!process.env.SESSION_SECRET || !process.env.ENCRYPTION_KEY) {
    throw new Error("SESSION_SECRET and ENCRYPTION_KEY must be set for security");
  }
  
  const sessionSettings: session.SessionOptions = {
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: new MemStore({
      checkPeriod: 86400000 // prune expired entries every 24h
    }),
    cookie: {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 4 * 60 * 60 * 1000 // Reduced to 4 hours for security
    }
  };

  app.set("trust proxy", 1);
  
  app.use(session(sessionSettings));
  
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy({ 
      usernameField: 'email',
      passReqToCallback: true 
    }, async (req, email, password, done) => {
      try {
        const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
        
        // Check rate limiting
        if (isRateLimited(clientIP)) {
          console.log(`Login attempt blocked for IP ${clientIP} due to rate limiting`);
          return done(null, false, { message: "Too many failed attempts. Please try again later." });
        }
        
        console.log(`Login attempt for: ${email}`);
        logSecurityEvent('LOGIN_ATTEMPT', req, { email });
        
        const user = await storage.getUserByEmail(email);
        
        if (!user) {
          recordLoginAttempt(clientIP, false);
          logSecurityEvent('LOGIN_FAILED_USER_NOT_FOUND', req, { email });
          return done(null, false, { message: "Invalid email or password" });
        }
        
        // Try new secure password verification first, then fall back to legacy
        let passwordValid = false;
        try {
          passwordValid = await verifyPasswordSecure(password, user.password);
        } catch (error) {
          // Fall back to legacy password verification for existing users
          console.log('Falling back to legacy password verification');
          passwordValid = await comparePasswordsLegacy(password, user.password);
          
          // If legacy verification succeeds, upgrade to new encryption
          if (passwordValid) {
            console.log('Upgrading user password to new encryption');
            const newHashedPassword = await hashPasswordSecure(password);
            await storage.updateUser(user.id, { password: newHashedPassword });
          }
        }
        
        if (!passwordValid) {
          recordLoginAttempt(clientIP, false);
          logSecurityEvent('LOGIN_FAILED_INVALID_PASSWORD', req, { email, userId: user.id });
          return done(null, false, { message: "Invalid email or password" });
        }
        
        recordLoginAttempt(clientIP, true);
        logSecurityEvent('LOGIN_SUCCESS', req, { email, userId: user.id });
        console.log(`User authenticated successfully: ${user.id}`);
        return done(null, user);
      } catch (error) {
        console.error('Authentication error:', error);
        return done(error);
      }
    }),
  );

  passport.serializeUser((user: any, done) => {

    done(null, user.id);
  });
  
  passport.deserializeUser(async (id: any, done) => {
    try {

      // Ensure ID is a string
      const userId = String(id);
      const user = await storage.getUser(userId);
      
      if (!user) {

        return done(null, false);
      }
      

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
        role: "user", // Default role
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
      
      req.login(user, (err) => {
        if (err) {
          console.error("Login error:", err);
          return next(err);
        }
        
        console.log("User logged in, session established");
        console.log("Session ID:", req.sessionID);
        console.log("Session data:", req.session);
        
        // Don't send password back to client
        const { password, ...userWithoutPassword } = user;
        res.json(userWithoutPassword);
      });
    })(req, res, next);
  });

  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      
      // Destroy the session completely
      req.session.destroy((err) => {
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