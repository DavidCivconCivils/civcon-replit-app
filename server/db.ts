import pkg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from "@shared/schema";

const { Pool } = pkg;

// Hosted Postgres (Neon) gets TLS with certificate checks. DATABASE_SSL_NO_VERIFY=1
// is an explicit opt-out for providers with self-signed certificates.
export function databaseSsl() {
  if (!process.env.DATABASE_URL?.includes('neon')) return undefined;
  return { rejectUnauthorized: process.env.DATABASE_SSL_NO_VERIFY !== '1' };
}

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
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
  connectionString: process.env.DATABASE_URL,
  ssl: databaseSsl(),
  // Fail fast instead of hanging forever if Postgres is unreachable/asleep.
  // Without this, a stuck connection silently stalls boot and the Replit
  // workflow times out waiting for port 5000 ("artifact encountered an error").
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});

// Hosted Postgres drops idle connections; without a listener that 'error' event
// would crash the process. The pool replaces the connection on next use.
pool.on('error', (err) => {
  console.error('[db] idle connection error (pool will reconnect):', err.message);
});

export const db = drizzle(pool, { schema });

// Startup banner so it's obvious which driver the running process uses.
console.log('[db] Connected via node-postgres (pg) driver — neon-http disabled');

// Non-blocking connectivity check so a DB problem surfaces as a clear log line
// at boot rather than a silent hang on the first query.
pool.query('SELECT 1')
  .then(() => console.log('[db] connectivity check OK'))
  .catch((err) => console.error('[db] CONNECTIVITY CHECK FAILED:', err?.message || err));
