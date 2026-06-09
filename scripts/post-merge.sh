#!/bin/bash
# Post-merge setup script — runs automatically after every task merge.
#
# IMPORTANT: This script must NEVER run database migrations (db:push).
# Schema migrations to production must be applied intentionally using
# scripts/migrate-prod.sh, not silently on every deploy.
set -e

echo "[post-merge] Installing dependencies..."
npm install --legacy-peer-deps

echo "[post-merge] Done. Database migrations are NOT run automatically."
echo "[post-merge] To apply schema changes to production, run: bash scripts/migrate-prod.sh"
