#!/usr/bin/env node
/**
 * Safe wrapper for drizzle-kit push.
 *
 * Adds two checks BEFORE drizzle-kit push is allowed to run:
 *
 *  1. DEV_DATABASE_URL must be set (drizzle.config.ts also enforces this,
 *     but we catch it early with a clearer message).
 *
 *  2. DEV_DATABASE_URL must NOT equal DATABASE_URL — i.e. the dev target
 *     must not be the same connection string as production. If they match,
 *     we refuse outright. This is the main accident prevention: a copy-paste
 *     mistake that sets DEV_DATABASE_URL to the Neon production URL would
 *     otherwise push the dev schema directly onto production.
 *
 * Run via:  npm run db:push   (package.json points here)
 */

import { execFileSync } from "child_process";

const dev = process.env.DEV_DATABASE_URL;
const prod = process.env.DATABASE_URL;

// ── Check 1: DEV_DATABASE_URL must be set ────────────────────────────────────
if (!dev) {
  console.error("");
  console.error("❌  ABORTED — DEV_DATABASE_URL is not set.");
  console.error("");
  console.error("    Set DEV_DATABASE_URL to your dev/staging Neon branch URL.");
  console.error("    Never use the production DATABASE_URL here.");
  console.error("");
  process.exit(1);
}

// ── Check 2: DEV_DATABASE_URL must not equal DATABASE_URL ────────────────────
if (prod && dev === prod) {
  console.error("");
  console.error("❌  ABORTED — DEV_DATABASE_URL and DATABASE_URL are identical.");
  console.error("");
  console.error("    This means db:push would target the PRODUCTION database.");
  console.error("");
  console.error("    Fix: set DEV_DATABASE_URL to your dev/staging Neon branch,");
  console.error("    not the same connection string as DATABASE_URL.");
  console.error("");
  console.error("    To apply schema changes to production intentionally, use:");
  console.error("      bash scripts/migrate-prod.sh");
  console.error("");
  process.exit(1);
}

// ── All checks passed — run drizzle-kit push ─────────────────────────────────
console.log("✅  Safety checks passed — DEV_DATABASE_URL is set and differs from DATABASE_URL.");
console.log("    Pushing schema to DEV database...");
console.log("");

try {
  execFileSync("npx", ["drizzle-kit", "push"], { stdio: "inherit" });
} catch {
  process.exit(1);
}
