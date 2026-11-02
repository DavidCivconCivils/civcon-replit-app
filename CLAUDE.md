# Claude Code Configuration — CivCon

## Behavioral Rules

- Do what has been asked; nothing more, nothing less
- NEVER create files unless they're necessary for the goal
- ALWAYS prefer editing an existing file to creating a new one
- NEVER proactively create documentation/README files unless explicitly requested
- NEVER save working files, notes, or tests to the root folder
- ALWAYS read a file before editing it
- NEVER commit secrets, credentials, or `.env`/`secrets.env` files
- ALWAYS commit and push every code change to git immediately after editing — do not wait to be asked

## File Organization

- NEVER save to the root folder — use the directories below
- `/client` — frontend (React + Vite, TypeScript)
- `/server` — backend (Express, TypeScript)
- `/shared` — shared schema/types
- `/scripts` — utility and migration scripts
- `/docs` — documentation and markdown

## Project Gotchas

- **`.tsx`/`.ts` are canonical.** Stale compiled `.jsx`/`.js` duplicates can shadow them in the Vite/build process. Edit the `.tsx`/`.ts` source only; never `git add -A` the stale duplicates (they're gitignored).
- **Database driver:** `server/db.ts` must use the node-postgres driver, not `neon-http`, against the Replit/helium Postgres instance. Dev and production databases are kept separate to prevent data loss.
- Emails/PDFs run in the background (fire-and-forget) so the API responds immediately — keep this non-blocking behavior.
- Keep source files under 500 lines: routes live in `server/routes/`, data access in `server/repositories/`, the schema in `shared/schema/`.
- Permissions: every capability is a key in `shared/permissions.ts`, checked on the server with `requirePermission` / `can` from `server/permissions.ts` and in the client with `usePermissions()`.

## Build & Test

```bash
npm run build                    # build
npm run check                    # type-check
npx tsx --test tests/*.test.ts   # test
```

- Run the type-check/build before committing
- Run tests after making code changes

## Security Rules

- NEVER hardcode API keys, secrets, or credentials in source
- NEVER commit `.env` files or any file containing secrets
- Validate user input at system boundaries
- Sanitize file paths to prevent directory traversal
