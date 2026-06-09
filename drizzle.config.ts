import { defineConfig } from "drizzle-kit";

// drizzle-kit (db:push / db:generate) must ALWAYS target the dev database only.
// Never run schema migrations directly against production — use scripts/migrate-prod.sh instead.
//
// DEV_DATABASE_URL is required. There is intentionally NO fallback to DATABASE_URL here,
// so that a misconfigured dev environment fails loudly rather than silently targeting production.
if (!process.env.DEV_DATABASE_URL) {
  throw new Error(
    "DEV_DATABASE_URL must be set before running drizzle-kit commands. " +
    "This prevents accidental schema changes against the production database. " +
    "Set DEV_DATABASE_URL to your dev/staging Neon database connection string."
  );
}

export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DEV_DATABASE_URL,
  },
});
