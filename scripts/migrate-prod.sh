#!/bin/bash
# migrate-prod.sh — Intentional, confirmed production database migration.
#
# Run this MANUALLY when a schema change needs to be applied to production.
# This script is NEVER called automatically (not by post-merge, not by CI).
#
# Usage:
#   DATABASE_URL="<prod-connection-string>" bash scripts/migrate-prod.sh
#
# Or if DATABASE_URL is already set in your environment:
#   bash scripts/migrate-prod.sh
set -e

if [ -z "$DATABASE_URL" ]; then
  echo ""
  echo "ERROR: DATABASE_URL is not set."
  echo "Set DATABASE_URL to your production Neon database connection string before running this script."
  echo ""
  exit 1
fi

echo ""
echo "========================================================"
echo "  PRODUCTION DATABASE MIGRATION"
echo "========================================================"
echo ""
echo "  Target: $( echo "$DATABASE_URL" | sed 's/:[^:@]*@/@REDACTED@/' )"
echo ""
echo "  WARNING: This will push schema changes to PRODUCTION."
echo "  Make sure you have a recent backup / point-in-time"
echo "  restore available in Neon before continuing."
echo ""
echo "  Type 'yes' to proceed, anything else to cancel:"
read -r CONFIRM

if [ "$CONFIRM" != "yes" ]; then
  echo "Cancelled. No changes were made."
  exit 0
fi

echo ""
echo "[migrate-prod] Running drizzle-kit push against production..."

# Explicitly unset DEV_DATABASE_URL so drizzle.config.ts reads DATABASE_URL.
# We temporarily override drizzle.config.ts by setting DEV_DATABASE_URL to
# DATABASE_URL so the config's required check passes but targets production.
# This ensures the migration always runs against DATABASE_URL regardless of
# what other env vars are present in the shell.
DEV_DATABASE_URL="$DATABASE_URL" npx drizzle-kit push

echo ""
echo "[migrate-prod] Migration complete."
