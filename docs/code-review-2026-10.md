# Civcon Office — Full Code Review (October 2026)

Read-only review of the whole app (server, data layer, background jobs, client). Duplicates across areas have been merged. Line numbers are approximate (±2).

**Automated checks**
- `npm run check` (tsc): passes, 0 errors
- `npx tsx --test tests/*.test.ts`: 16/16 pass (only training import, company context and expiry email have tests)
- `npm run build`: succeeds; main JS bundle is 1.7 MB (437 KB gzip), and the logo SVG is 540 KB
- `npm audit --omit=dev`: 47 vulnerabilities (5 critical, 23 high). Direct deps affected: `jspdf` (critical), `express`, `drizzle-orm`, `nodemailer`, `ws`, `xlsx` (no npm fix), `node-quickbooks`, `zod`, `postcss`

Severity: **C** = Critical, **H** = High, **M** = Medium, **L** = Low.

---

## 1. Act on these first

| # | Sev | Problem | Where |
|---|-----|---------|-------|
| 1 | C | **A requester can create an already-approved requisition.** `insertRequisitionSchema` only omits id/companyId/number/timestamps, so the client can send `status`, the `contractsApproved*`/`financialControllerApproved*` fields and `totalAmount`. This skips the whole approval chain and records fake approvers. | `shared/schema.ts:428`, `server/routes.ts:2404`, `server/storage.ts:1466` |
| 2 | C | **Requisition total is taken from the client and never recomputed from the items.** The PO copies it, so £50k of items can be submitted as £10. | `routes.ts:2425`, `2802` |
| 3 | C | **Anyone on the internet can self-register** as an active `requester` in the main company, with no invite, approval or email verification. Combined with #4 they can delete or alter data and send emergency POs to suppliers. | `server/auth.ts:132-175`, `client/src/pages/login.tsx` |
| 4 | C | **Most write routes check only "logged in", not role.** Affected: projects, preferred suppliers, delivery addresses, suppliers (incl. import and delete-with-cascade), depots, supplier items, subcontractors and their certs, vehicles, and cert-type find-or-create. For example, a requester can change a supplier's email so future PO emails go to them (invoice fraud). | `routes.ts:572-1676`, `5556`, `7023-7059` |
| 5 | C | **Committed real passwords.** `scripts/reset-password.ts` defaults to resetting two real `@civconcivils.co.uk` accounts to a hardcoded password and reactivating them. **Rotate those passwords**, remove the defaults, and purge them from git history. | `scripts/reset-password.ts:74-75` |
| 6 | C | **Server response cache leaks between users.** `/api/purchase-orders` is cached by company+URL, but the response is filtered per user/role, so a requester can see the admin's full PO list (or the reverse) for 60s. `email-status` and `dashboard/stats` have the same problem, and the cache runs *before* the role check. Error responses are cached too. | `server/middleware/caching.ts:13-29`, `routes.ts:3255`, `3345`, `5758` |
| 7 | C | **Email queue resends on success.** A failure log row keeps `queueId`. On the next successful retry, deleting the queue row hits the FK, throws, and the email is retried again, so the supplier gets the PO 2–3 times and it is shown as "failed". | `server/emailQueue.ts:543`, `606-618` |
| 8 | C | **The database cannot be rebuilt from migrations.** These tables have no migration: `employees`, `job_roles`, `certification_types`, `employee_certifications`, `emergency_pos`, `vehicles`, `system_logs`, `insurance_documents`. Many columns are missing too. The journal lists only 0000–0002, and its timestamps are out of order. `0008_companies.sql` fails on a fresh DB. | `migrations/`, `migrations/meta/_journal.json` |
| 9 | C | **"Create Purchase Order" dialog never works.** It calls `.filter` on the paginated `{requisitions,…}` object (throws), looks for the wrong stage, fetches the list instead of the details, and only allows `finance` although the button shows for admin/FC. | `client/src/components/orders/PurchaseOrderForm.tsx:32-89` |
| 10 | C | **New requisitions are saved as `"Pending"` (capital P).** Dashboard counts, the aging list, the approval dialog and the stepper all compare against `'pending'`, so new requisitions are missed. | `client/src/components/requisitions/RequisitionForm.tsx:389` |
| 11 | H | **Passwords and session cookies are written to `error_logs`.** The response logger saves `req.body` for every 4xx/5xx: failed register, password reset, login rate-limit, user create. The final error handler saves all headers, including `Cookie`. The table isn't company-scoped. | `server/errorLogger.ts:86-177`, `routes.ts:440`, `7700-7724` |
| 12 | H | **Any user can email any PO (pending/cancelled/not theirs) to the supplier**, singly or in unlimited bulk, and the PDF names the *sender* as approver. | `routes.ts:3592-3995` |
| 13 | H | **Hardcoded CC of two personal Civcon addresses** on every company's training reminder. It also passes `createdBy: email` where an FK to user id is expected (likely fails silently but reports success). | `routes.ts:5505-5514` |
| 14 | H | **WebSocket "auth" only checks that a `connect.sid=` cookie is present.** Broadcasts with no company context (e.g. tracking pixel events with recipient emails) go to every socket, including anonymous ones. Notifications go to the whole company, not the recipient. | `routes.ts:7646-7697`, `server/trackingService.ts:90`, `storage.ts:1949` |

---

## 2. Approval workflow and purchase orders

- **H** Status changes are read-then-write with no `WHERE status = expected`, and `purchase_orders.requisition_id` has no unique constraint. A double-click or two FCs at once creates **two POs** for one requisition. — `routes.ts:2718-2803`, `4019`; `schema.ts:201`
- **H** The requisition is set to FC-approved *before* the PO insert. If the insert fails, the requisition is stuck with no PO and can't be retried. — `routes.ts:2784-2832`
- **H** Reject/cancel are allowed from any state, including after the PO is issued (`processed`). The issued PO stays live. — `routes.ts:2744-2843`
- **H** No separation of duties: a requester who is a CM can approve their own requisition, and one FC can do stages 2 and 3 and issue. Admin can do everything alone. — `routes.ts:2724-2748`, `4182`
- **H** The Finance/admin `PUT /api/requisitions/:id` uses the same unsafe schema, so it can rewrite status/approvers/`requestedById`. It works after a PO exists (PO not resynced), and item replacement is delete+insert with a hand-made "rollback". — `routes.ts:2596-2655`
- **H** `POST /api/purchase-orders` doesn't check the requisition is approved. The client controls status/amount/poNumber/issuedBy. It emails at once and marks the requisition `processed`, which conflicts with the pending→issue flow. — `routes.ts:3997-4171`
- **H** `PUT /api/purchase-orders/:id`: its status enum (`draft|confirmed|delivered…`) doesn't match the schema (`pending|issued|cancelled`). Setting `issued` skips `/issue`. Amounts of an issued PO can be changed with no audit or re-approval. Items are deleted and re-inserted without a transaction. — `routes.ts:4256-4351`
- **H** PO PDF download returns 400 for every auto-created PO because it requires `approvedById`, which only the legacy create route sets. — `routes.ts:3418`, `3483`
- **H** Subcontractor-only requisitions (supplier null) vanish from the PO list (inner join), get no CM notification, and fail PDF/email. — `storage.ts:1586`, `routes.ts:2459`, `2032`, `2086`
- **H** REQ/PO/EPO numbers use `MAX()+1` with no lock, so concurrent submits collide (500, submission lost). Numbers are unique globally but sequenced per company, so two companies with an empty prefix collide. — `storage.ts:1451-1461`, `1651-1673`, `2853-2895`
- **M** `/issue` doesn't re-check subcontractor compliance and isn't atomic (a second issuer overwrites the first). — `routes.ts:4175-4254`
- **M** Deleting a PO resets the requisition to `pending` but keeps the approval fields. It isn't atomic, the reason `.trim()` crashes on non-strings, and the PO cache isn't invalidated. — `storage.ts:1705-1772`, `routes.ts:4357-4404`
- **M** Client: final approval asks for a PO number the server ignores. "approved" leaves the PO pending, and `/issue` sets `processed`, so there are two competing "done" paths. — `RequisitionApprovalDialog.tsx:145-151`, `452-463`
- **M** Client: the "Ready for PO" tab lists `contracts_approved` (FC stage), so Process fails with "Invalid approval workflow state". It is desktop-only and page-1-only. — `client/src/pages/orders.tsx:132`, `1474-1550`
- **M** Client: every CM/FC approval toasts "Purchase order has been created" because it reads `data.requisition?.status` from a bare response. — `RequisitionApprovalDialog.tsx:177`
- **M** The approval email says the PO "has been issued" while it's still pending. Status `'pending'` passes validation but always returns 403. There is no resubmit-after-reject path. — `routes.ts:2701`, `2936`
- **M** Emergency POs: project not validated, depot not checked against supplier, weekly quota races, `emergencyLimit || 3` turns 0 (blocked) into 3, `estimatedCost` checked with `parseFloat` but stored raw (500), notifications skip FC, and the email hardcodes "Civcon Civils". — `routes.ts:6427-6650`, `storage.ts:2800-2826`
- **M** Reconcile/awaiting-reconciliation exclude `financial_controller`, and reconcile has no "already reconciled" guard. — `routes.ts:6377`, `6653`

## 3. Security and access control (beyond section 1)

- **H** "admin" is global across companies: it can list/edit/delete every company's users, grant itself any company, read global error logs and email all users. **Confirm intended model**; if companies are separate tenants this is an isolation break. `PUT /api/users/:id` mass-assigns the body (role not checked against `USER_ROLES`). — `routes.ts:279-541`, `server/companies.ts:180`, `324-348`
- **H** Same-company IDOR: requisition `/pdf`, `/email`, `/fresh`, `/api/debug/requisition-depot/:reqId`, PO `/pdf` and `/wcs-export` skip the ownership check that `GET /:id` applies. — `routes.ts:2014`, `2068`, `2180`, `2336`, `3461`, `3534`
- **H** Error logs have no `company_id`. Any company's admin sees others' payloads (requisition data, employee data) and can clear them. — `storage.ts:2260-2298`
- **H** `POST /api/admin/migrate-depot-assignments` is a one-off migration left in production. It rewrites every company's requisitions (unscoped, N+1). — `routes.ts:6157`, `server/migrateDepotAssignments.ts`
- **M** No server-side idle timeout: the cookie lasts 7 days, and the 30-min timeout is client-only (and never fires, see §5). — `auth.ts:66-72`
- **M** Password changes/resets don't kill existing sessions. — `auth.ts:309-342`, `routes.ts:446-505`
- **M** HTML injection in emails: rejection reason, FC note, names, project/depot names, document/policy names and the compliance report are not escaped. `htmlEscape` exists but is barely used. — `routes.ts:2140`, `3157`, `3217`, `3694`, `6587`; `server/complianceReminders.ts:106-216`; `server/notificationService.ts:45`
- **M** Rate limits are in-memory per instance. There is no per-account lockout. `/api/vehicle-lookup` is unlimited (DVSA quota). — `auth.ts:123-130`, `routes.ts:7303`
- **M** Reads open to every role: email bodies per entity (`/api/email-logs/:type/:id`), tracking stats/emails (IP, UA, recipients; unbounded `limit` → N+1), reports incl. per-user spend, employee PII, calendar. — `routes.ts:6195`, `6895`, `6914`, `5913-5975`
- **M** Shared reference data: certification types and job roles are global. Any company can rename them; update has no cross-company guard (delete does). — `storage.ts:2563-2575`, `routes.ts:5590`
- **M** Mass assignment in other schemas: suppliers (`createdBy`, `status`), projects (`userId`), error-log POST (any column), supplier items (raw body, `id` on PUT), insurance docs (raw body, arbitrary `documentUrl` → possible `javascript:` link), vehicles (`motData`). — `schema.ts:364-438`, `routes.ts:1285-1341`, `6299`, `7478-7518`, `7023`
- **M** Updates can point a record at another company's project/supplier/depot (no ownership check on update or EPO depot). — `storage.ts:1517`, `2773-2798`
- **M** 5xx responses return raw `err.message` (SQL/constraint text). The final handler also shadows the one in `index.ts`. — `routes.ts:7700`, and many inline catches
- **M** CSV exports allow spreadsheet formula injection (`=HYPERLINK…`). The supplier CSV also doesn't escape quotes. — `shared/trainingImport.ts:311`, `routes.ts:1408`
- **M** `xlsx@0.18.5` parses user uploads and has known prototype-pollution/ReDoS CVEs. — `ImportCertificationsModal.tsx:47`
- **L** Debug/test endpoints in production: `/api/test/email` (leaks SMTP host/user), `/api/debug/requisition-depot`, `sync-git` (`execSync` blocks the event loop). — `routes.ts:4430`, `2336`, `4687`
- **L** User enumeration: "Email already in use", and a public `/api/auth/companies` lists all companies. Emails are case-sensitive, so duplicate accounts are possible. — `auth.ts:143`, `companies.ts:203`
- **L** CSRF relies only on SameSite=Lax. `express.urlencoded` is enabled. — `index.ts:32`
- **L** Cron secret compared with `!==` (not timing-safe), and one company's error aborts the loop for the rest. — `routes.ts:162-176`
- **L** TLS verification disabled for DB connections (`rejectUnauthorized:false`). — `server/db.ts:23`, `auth.ts:51`
- **L** Weak CSP (`script-src 'unsafe-inline'`, `connect-src ws: wss:` any host). — `server/config/security.ts:52`
- **L** `server/encryption.ts` is homemade XOR "encryption" (unused, delete it). `server/replitAuth.ts` is unused and stores refresh tokens in the session (delete it).
- **L** `uncaughtException` is swallowed, so the process keeps running in an unknown state. If `EMAIL_*` env vars are missing, startup rejects and the server hangs without listening. — `index.ts:14-19`, `106`; `emailQueue.ts:87`

## 4. Data layer

- **H** No transactions anywhere, although the pg driver supports them. Affected: requisition+items, PO+status, supplier delete (hard-deletes POs/requisitions and fails midway on EPO/depot FKs), supplier merge (fails on depot FK after moving data; EPOs/preferred/audit rows not moved), user delete (wipes email logs, then FK-fails). — `storage.ts:891-1031`, `464-480`, `1465-1488`
- **H** Unscoped one-off scripts in the repo can mass-change workflow status or reactivate every user (`inspect-users-table.ts` runs `UPDATE users SET is_active = true` with no WHERE). Delete them. — `update-pending-to-processed.js`, `update-pending-with-po-to-processed.ts`, `revert-processed-to-pending-po.js`, `scripts/inspect-users-table.ts:44`, `scripts/activate-*.ts`
- **M** Hidden row caps: `getProjects` returns 50 and `getSuppliers` 100. Older projects vanish from lists and dropdowns, the supplier duplicate-email check misses most rows, CSV export is truncated, and new projects/suppliers only link to the first 50/100. — `storage.ts:594`, `741`, `803`
- **M** Requisition tab counts are wrong: "All" equals the filtered count, "approved" counts `processed` while the list doesn't, and `page<1` / unbounded `pageSize` aren't guarded. — `storage.ts:1255-1353`, `routes.ts:1939`
- **M** Spend reports include cancelled/pending POs. The monthly trend groups on nullable `issue_date`. Month bounds shift a day in BST. User spend misses `processed`. — `storage.ts:1822-1915`, `routes.ts:5792`
- **M** GET preferred-suppliers *writes* to the DB, re-adding every missing supplier, so a removal is undone on the next view. There's no unique key, so concurrent GETs insert duplicates. — `routes.ts:654-712`
- **M** No DB enforcement of "one default / one collection address"; project+collection address insert isn't atomic. Default address sorts last (`asc(isDefault)`). — `storage.ts:602-718`, `641`
- **M** QuickBooks tokens: plaintext, delete-then-insert, no unique `company_id`. — `storage.ts:3096-3113`
- **M** `createEmployeeCertification` silently overwrites the latest cert of the same type, losing history. — `storage.ts:2680-2717`
- **M** `addHistoricalChangelogs.sql` is broken (`ON CONFLICT (version)` with no constraint; text[] into jsonb).
- **L** Missing indexes on hot FKs: requisitions(project_id, supplier_id), requisition_items(requisition_id), purchase_orders(requisition_id), notifications(user_id, company_id, is_read), supplier_items/depots(supplier_id), tracking_token columns.
- **L** LIKE search doesn't escape `%`/`_`. Search matches only the REQ number though the placeholder promises project etc. — `storage.ts:770-797`, `1274`
- **L** Catalog pagination is ordered by a non-unique key, so items repeat or are skipped. — `storage.ts:1154`
- **L** Expiry dates are stored as timestamps and compared in local time (off-by-one around BST). — `schema.ts:304-321`, `storage.ts:2084`, `3062`
- **L** FK-blocked deletes (project with requisitions, subcontractor with requisitions) return 500 instead of a clear 409.
- **L** Dead storage methods (~16, e.g. `getAllUserEmails`, `createTrackingToken` which inserts a fake "opened" event), plus duplicated `IStorage` declarations. — `storage.ts:272-292`

## 5. Background jobs, email, PDF

- **H** Queue rows are never claimed (`processing` is never written), so multiple instances (Autoscale + `reusePort`) send the same email. — `emailQueue.ts:388-424`
- **H** Queue stalls: it doesn't run at startup, retries use an in-memory `setTimeout` (lost on restart), only 10 rows are taken per run with no loop (bulk send of 30 only sends 10), and emails queued mid-batch are dropped. — `emailQueue.ts:72-78`, `332`, `389-407`, `600`
- **H** If logging fails after a successful send (e.g. `to` > 255 chars), the email is reported as failed. — `emailQueue.ts:171-236`
- **M** Manual retry of a failed email can never succeed (same `retryCount >= maxRetries` condition). The retry delay is a fixed 5 min with no backoff, and a failing DB update in the catch causes endless resends. — `emailQueue.ts:566`, `585-595`, `738`
- **M** Failed email logs get `sentAt` (defaultNow), which skews duplicate checks and stats. The compliance-report duplicate check ignores the queue, so overlapping cron runs double-send. — `complianceReminders.ts:53-62`
- **M** Approval emails go to **inactive** users, and the fallback to finance is skipped while inactive CMs exist. Changelog emails go to all users in all companies, including inactive ones. — `notificationService.ts:11-15`, `routes.ts:4791`, `5042`
- **M** Open tracking can't distinguish recipients: one pixel token for To/CC/BCC, so the requester opening their CC counts as "supplier viewed". — `emailQueue.ts:141`, `trackingService.ts:294`
- **M** PDF: item descriptions truncated to 47 chars, delivery instructions to 2×32 chars, addresses to 3–4 lines. Box heights don't match drawn content. Footer sections ignore page breaks, so 8+ items clip off the page. The total is recomputed with floats instead of using stored totals. "Requested by" prints the internal **user ID**. A render failure emails a **0-byte PDF**. — `server/pdf.ts:178`, `380-806`, `565`, `799`, `831`
- **M** DVSA: no fetch timeouts or retries, the cron always returns ok, 401s don't refresh the token, and the logic is duplicated in 3 places. — `server/dvsaScheduler.ts`, `routes.ts:7121`, `7261`, `7327`
- **M** Report settings fall back to defaults when the schema changes, which can silently re-enable a report a company turned off. — `server/reportSettings.ts:13`
- **L** Hardcoded Civcon branding and URLs in a multi-company app (production URL, "Civcon Civils" fallback, training footer, PDF default address, single From address). — `emailQueue.ts:18`, `notificationService.ts:40`, `trainingExpiryEmail.ts:103`, `pdf.ts:38`
- **L** Sensitive data in logs: tracking tokens, recipients, attachment data, SMTP user. — `emailQueue.ts:130`, `301`, `492`; `testEmail.ts:14`
- **L** Queue stats are always wrong (`sent`/`processing` never exist). The queue table grows forever with base64 attachments. Every queued email creates an in-app notification.
- **L** Training import marks already-expired cards as "Valid". A bare year "2028" is parsed as an Excel serial date (1905). — `trainingImport.ts:399`, `shared/trainingImport.ts:235`
- **L** Dead modules: `quickbooks.ts` (also has a fixed OAuth `state`, so no CSRF protection), `testEmail.ts` (SSLv3, no TLS verify), `changeTracker.ts`, `changelogTracker.ts` (uses `require` in ESM), `autoChangelogTracker.ts`, `seedChangeLog.js` (imports files that don't exist).

## 6. Client: broken features

- **H** Wrong password on login shows "Session expired" and reloads the page: the global 401 handler treats the login 401 as session expiry. — `client/src/lib/queryClient.ts:34-41`
- **H** "Forgot password" can never work (the endpoint requires a logged-in admin). — `login.tsx:158-190`, `auth.ts:309`
- **H** Inactivity timeout never fires: the timer resets on every background query success (30s polling). — `SessionTimeoutProvider.tsx:273-289`
- **H** Supplier audit trail and supplier export are unreachable: `/api/suppliers/:id` is registered first and returns 400. PO audit-trail list is shadowed the same way. — `routes.ts:900` vs `1096`, `1392`; `4412` vs `3391`
- **H** Subcontractor Export button always fails (no `/api/subcontractors/export` route). — `pages/subcontractors.tsx:78`
- **H** Inline "create job role" in Add Employee casts the raw `Response`, so the role id/name is `undefined`. — `AddEmployeeModal.tsx:67`
- **H** "Archive Supplier" just re-saves the email (does nothing), "Merge" just closes the panel, and supplier delete is unreachable. — `pages/suppliers.tsx:909-916`, `189`
- **H** Orders page opens on a tab only finance/admin have, so other roles see a blank page. — `pages/orders.tsx:47`, `771`
- **H** Edit Project does nothing (the detail view returns early before the form renders). The requisition count is always 0 (`.filter` on the paginated object). Pending POs show "1 Jan 1970". — `pages/projects.tsx:90-98`, `ProjectDetailView.tsx:65`, `401`
- **H** Users form: 6-char passwords allowed but login requires 8, so the user can't sign in. An empty password on create causes a 500. The `compliance` role is missing from the dropdown, so editing a compliance user changes their role. — `pages/users.tsx:83-93`, `612`
- **H** PO edit form: no `pending` status (blank Select, fails validation), `issueDate` required, `min=1` blocks decimal quantities, £0 lines rejected. — `PurchaseOrderEdit.tsx:25-32`, `476`
- **H** Timeout logout doesn't reload, so stale user state can bounce Login → Dashboard → 401. (Needs verification.) — `SessionTimeoutProvider.tsx:83`, `221`
- **M** Role mismatches between UI and server, which show buttons that 403:
  - Edit requisition: shown to the requester (desktop) and CM (mobile); the server allows only admin/finance.
  - Cancel: shown to finance/admin; the server allows only the requester. Mobile has no Cancel button at all.
  - CM: shown PO Edit/Issue.
  - Works-type tag: shown to everyone.
  - Subcontractor `?new=true`: opens the form for any role.
  - Training/fleet: no UI gating.
  - No role guards on `/users`, `/settings`, `/email-tracking`, `/awaiting-fc`.

  Where: `pages/requisitions.tsx:921`, `994`, `1109`; `orders.tsx:85`; `App.tsx:36`; `Header.tsx:97`.
- **M** "Processed" tab filters `status=approved` but issued POs are `processed`. Badge and list disagree, and the stepper shows 1/4. — `requisitions.tsx:142-147`
- **M** Data computed from page 1 only: works-type filter, order performance (mostly N/A), project "outstanding" badge, awaiting-FC (100, no paging). — `requisitions.tsx:201`, `orders.tsx:115`, `ProjectCard.tsx:19`, `awaiting-fc.tsx:38`
- **M** Stale lists: the server caches `/api/purchase-orders`, `/api/suppliers`, `/api/dashboard` but PO edit/delete, supplier merge/import don't invalidate. Several WS events have no client handler. Global `staleTime` is 5 min with `refetchOnMount:false`. The dashboard "Refresh" button shows new time with old numbers. — `routes.ts:4340`, `4395`, `1136`, `1426`; `useWebSocket.ts:57-114`; `queryClient.ts:79`
- **M** Company access removed mid-session: the server silently switches company but the client keeps the old company's cached lists. — `companies.ts:153`, `useCompanies.ts`
- **M** WebSockets: 3 sockets per tab (MainLayout re-opens one on every navigation), reconnects after unmount, no backoff, and it retries every 3s forever on the login page. — `useWebSocket.ts:40-128`, `App.tsx:204`, `MainLayout.tsx:18`
- **M** Expiry dates off by one in BST: `new Date('YYYY-MM-DD')` is UTC midnight. Also, cert expiry month overflow means Jan 31 + 1 month = Mar 3, and fleet stats vs list disagree on "MOT due today". The same bug is in `formatDate`. — `ExpiryDateDisplay.tsx`, `EmployeeDetailsPanel.tsx:234`, `subcontractors.tsx:139`, `AddCertificationModal.tsx:219`, `fleet.tsx:268`, `client/src/lib/utils.ts:21`
- **M** Requisition form: quantity `step=0.01` while the DB/edit views allow 0.001, the error toast hides the server message (e.g. compliance block), and the default request date is UTC (yesterday between 00:00–01:00 BST). — `RequisitionForm.tsx:435`, `1200`, `1479`
- **M** Lightweight requisition editor: background refetch overwrites edits in progress, there is no validation, and clearing a number field snaps it to 0. — `RequisitionViewEditLightweight.tsx:114-124`
- **M** supplier-items page renders **nothing between 640–767 px**: desktop is `md:block` but the mobile list is `sm:hidden`. Also a "No items" flash while loading. — `pages/supplier-items.tsx`, `client/src/index.css:616`
- **M** Fleet drawer can show the wrong vehicle's MOT data (a race when switching vehicles). — `fleet.tsx:191-246`
- **M** Email-tracking type filter always returns true. — `email-tracking.tsx:117`
- **M** Deploy auto-reload discards unsaved forms without a prompt. — `useDeploymentReload.ts:157`
- **M** Subcontractor reminder toast reads "sent to undefined" (raw Response). — `subcontractors.tsx:110`
- **M** Client error logger overrides `console.error`: it throws on circular objects, serialises errors as `{}`, and POSTs every WS error. — `client/src/lib/errorLogger.ts:54`
- **M** Bulk email is fire-and-forget (always "succeeds", status never refreshed). Excel export puts all IDs in a GET URL (414 with many POs). — `orders.tsx:481-525`, `641`
- **M** Reports page: "Generate Report" is an `alert()` stub, "Export" has no handler, filters do nothing, and it divides by zero (NaN%). — `pages/reports.tsx`
- **M** Emergency wizard: cost has no client min/max, so the £25k / >0 rules are only reported after step 4. — `EmergencyBreakdownWizard.tsx:345`
- **L** Double-submit possible: email buttons, PO email, Issue PO (no confirmation, shared disabled state), supplier-items submit.
- **L** Blob URLs never revoked. The anchor is not removed and the URL is revoked too early (Safari). — `orders.tsx:352`, `374`; `requisitions.tsx:336`
- **L** `useAutoRefresh` keys don't match real keys (no-op) and reset every render.
- **L** Orders: "Requisition #" column shows the DB id, and the status filter lacks `pending`.
- **L** Header Profile/Help do nothing. Theme provider is wrapped twice. `TOAST_LIMIT=1`. Raw `400: {"message"}` errors are shown to users. Last-company is remembered across users on a shared PC.
- **L** Settings: a background refetch overwrites unsaved edits, and a query error shows "Loading…" forever.
- **L** Accessibility: custom training modals have no dialog role, focus trap or Esc. There are clickable divs/cards with no keyboard support, icon buttons with no labels, `<Button>` inside `<a>`, and an unlabelled `<select>`.

## 7. Dead code and repo hygiene

- Unused requisition editors: `RequisitionViewEditMinimal`, `…Optimized`, `…UltraOptimized` (~1,600 lines), and `RequisitionEdit` (imported, never rendered). Two live editors do the same job (`RequisitionViewEditLightweight`, `RequisitionViewEdit`).
- Unused components/hooks: `components/admin/ErrorLogsManager.tsx`, `SupplierAuditTrail`, `SupplierItemsDialog`, `SupplierUpdateCascadeInfo`, `useOptimisticMutation`, `useVirtualization`. Two react-query persist packages are installed but unused.
- Duplicate routes: `GET /api/requisitions/:id` (1970 & 2234), `DELETE /api/error-logs` (6241 & 6323), `GET /api/user` (routes.ts:208 shadowed by auth.ts:301).
- 14 stale compiled `.js`/`.jsx` files are tracked in `client/src` (`.gitignore` only covers `*.jsx`, and ignoring doesn't untrack). The build's `clean-jsx` step deletes some of them, dirtying the tree.
- Root-folder clutter (against CLAUDE.md): `cookies.txt` (empty of cookies, but committed), `test-*.js`, `test-pdf-output.pdf`, one-off status scripts, `CHANGELOG_SYSTEM_GUIDE.md`, `attached_assets/` prompt dumps.
- Oversized files (>500 lines): `server/routes.ts` (7,727), `server/storage.ts` (3,128), `RequisitionForm.tsx` (2,087), `orders.tsx` (1,638), `requisitions.tsx` (1,403), `fleet.tsx` (1,372), `training-matrix.tsx`, `users.tsx`, `schema.ts`, `suppliers.tsx`, `AddCertificationModal.tsx`, and ~15 more.
- Role/permission rules are copy-pasted per route and per view; `'operations'` is checked everywhere but isn't a real role. A single permission map shared by server and client would remove a whole class of the mismatches above.
- Test coverage is thin: nothing covers the approval workflow, PO creation, email queue or permissions.

---

## Suggested fix order

1. **Today:** rotate the committed passwords. Disable public registration. Lock the requisition/PO schemas to server-controlled status, approver and total fields. Remove the hardcoded CC. Fix the response cache key (or remove caching on per-user routes). Redact passwords and cookies from error logs.
2. **This week:** add role middleware to all write routes. Make approvals atomic (conditional update + unique PO per requisition + transaction). Fix the email-queue resend/claim/stall bugs. Authenticate WebSockets.
3. **Next:** rebuild migrations from the current schema. Fix the broken client features in §6 (PO form, "Pending" casing, orders default tab, login 401, archive supplier, job role, project edit, route ordering). Fix the date helpers.
4. **Ongoing:** delete the dead code and root scripts. Split `routes.ts`/`storage.ts` by domain. Add tests for the approval workflow and permissions. Update vulnerable deps (`jspdf`, `express`, `drizzle-orm`, `nodemailer`, `ws`; replace `xlsx`).
