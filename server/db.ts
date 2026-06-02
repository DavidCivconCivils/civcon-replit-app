import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from "@shared/schema";

// In production use the Neon database; in development use the Replit Helium database
const isProduction = process.env.NODE_ENV === 'production';
export const DATABASE_CONNECTION_URL = (isProduction && process.env.NEON_DATABASE_URL)
  ? process.env.NEON_DATABASE_URL
  : process.env.DATABASE_URL;

if (!DATABASE_CONNECTION_URL) {
  throw new Error(
    "No database URL found. DATABASE_URL (dev) or NEON_DATABASE_URL (prod) must be set.",
  );
}

const sql = neon(DATABASE_CONNECTION_URL);
export const db = drizzle(sql, { schema });