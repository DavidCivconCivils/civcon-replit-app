---
name: Production restore via boot-block
description: How to safely run one-time data restoration against the Neon production database from within the deployed app.
---

## Rule
To restore data to production Neon DB when the workspace cannot reach it directly, embed a boot-block in `server/index.ts` guarded by a production-only env var (e.g. `RUN_PROD_RESTORE=true`), then remove both the code and the env var after it runs successfully.

**Why:** The workspace DATABASE_URL points to local/dev postgres. The only reliable path to Neon production is from inside the running deployed app, which has the real DATABASE_URL injected.

**How to apply:**
1. Write the restore logic in a separate TS file (e.g. `server/restoreProdData.ts`).
2. Use `import pkg from 'pg'; const { Client } = pkg;` — NOT `import { Client } from 'pg'` (named ESM export fails in the esbuild dist).
3. Add `if (process.env.RUN_PROD_RESTORE === 'true') { await runRestore(); }` early in the async boot function in `index.ts`.
4. Set `RUN_PROD_RESTORE=true` as a production-only env var.
5. Deploy. Watch runtime logs for `[restore]` lines confirming success.
6. Remove the restore file, the boot-block import, and delete the env var. Redeploy clean.
