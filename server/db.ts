import pkg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from "@shared/schema";

const { Pool } = pkg;

// In development, DEV_DATABASE_URL is required — there is intentionally NO fallback to
// DATABASE_URL. This ensures dev activity (including any accidental db:push) can never
// reach the production database, even if DATABASE_URL is present in the environment.
//
// In production (NODE_ENV=production), DATABASE_URL is used exclusively.
const isProduction = process.env.NODE_ENV === 'production';

let connectionString: string;

if (isProduction) {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL must be set in production. Check your deployment secrets.",
    );
  }
  connectionString = process.env.DATABASE_URL;
} else {
  if (!process.env.DEV_DATABASE_URL) {
    throw new Error(
      "DEV_DATABASE_URL must be set in development. " +
      "Set DEV_DATABASE_URL to your dev/staging Neon database connection string. " +
      "There is no fallback to DATABASE_URL — this is intentional to protect production data.",
    );
  }
  connectionString = process.env.DEV_DATABASE_URL;
}

// IMPORTANT: We use node-postgres (pg) here, NOT @neondatabase/serverless.
// The neon-http driver returns stale/cached reads and silently no-ops writes
// against Replit's built-in (helium) Postgres — this caused every write to the
// users table (is_active, lastLoginAt, password resets) to appear to vanish,
// and reads to return inconsistent/cached rows (e.g. a count showing all users
// active while a row read showed the same user inactive). node-postgres is the
// same driver auth.ts already uses for session storage and reads/writes
// correctly. It also restores real transaction support.
const pool = new Pool({
  connectionString,
  ssl: connectionString.includes('neon') ? { rejectUnauthorized: false } : undefined,
  // Fail fast instead of hanging forever if Postgres is unreachable/asleep.
  // Without this, a stuck connection silently stalls boot and the Replit
  // workflow times out waiting for port 5000 ("artifact encountered an error").
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});

export const db = drizzle(pool, { schema });

// Startup banner so it's obvious which driver and database the running process uses.
const dbLabel = isProduction ? 'PRODUCTION (DATABASE_URL)' : 'DEVELOPMENT (DEV_DATABASE_URL)';
console.log(`[db] Connected via node-postgres (pg) driver — environment: ${dbLabel}`);

// Non-blocking connectivity check so a DB problem surfaces as a clear log line
// at boot rather than a silent hang on the first query.
pool.query('SELECT 1')
  .then(() => console.log('[db] connectivity check OK'))
  .catch((err) => console.error('[db] CONNECTIVITY CHECK FAILED:', err?.message || err));
