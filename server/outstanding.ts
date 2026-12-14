// What is waiting for a user to act on, across every company they work in.
// Counts only the stages the user's role can act on (shared/outstanding.ts).
import { type Express } from "express";
import { sql } from "drizzle-orm";
import { db } from "./db";
import { can } from "./permissions";
import { getUserCompanySummaries } from "./companies";
import { maybeCompanyId, runWithCompany } from "./companyContext";
import { QB_FLAG_FROM } from "@shared/quickbooksFlag";
import { STAGES, summarise, type OutstandingItem, type OutstandingSummary, type StageKey } from "@shared/outstanding";

type Actor = { id: string; role?: string | null };

/** The stages a user can act on. */
export async function stagesFor(user: Actor): Promise<StageKey[]> {
  const allowed: StageKey[] = [];
  for (const stage of STAGES) if (await can(user, stage.permission)) allowed.push(stage.key);
  return allowed;
}

const REQUISITION_STATUS: Partial<Record<StageKey, string>> = {
  contracts: "pending",
  fc: "contracts_approved",
  raise_po: "financial_controller_approved",
};

/**
 * Outstanding items at the given stages in the given companies: longest waiting first, or
 * with "needed_by", soonest needed first and then longest waiting (compareByNeededBy).
 */
export async function listOutstandingItems(companyIds: number[], stages: StageKey[], order: "oldest" | "needed_by" = "oldest", limit = 1000): Promise<OutstandingItem[]> {
  if (!companyIds.length || !stages.length) return [];
  const ids = sql.join(companyIds.map((id) => sql`${id}`), sql`, `);
  const statuses = stages.map((s) => REQUISITION_STATUS[s]).filter((s): s is string => !!s);
  const parts = [];
  if (statuses.length) {
    parts.push(sql`
      SELECT 'requisition' AS kind, r.id, r.company_id, r.requisition_number AS number, lower(r.status) AS status,
             p.name AS project_name, r.requested_by_name, r.total_amount::text AS total_amount,
             r.delivery_date::text AS delivery_date,
             CASE lower(r.status)
               WHEN 'pending' THEN r.created_at
               WHEN 'contracts_approved' THEN COALESCE(r.contracts_approved_at, r.updated_at, r.created_at)
               ELSE COALESCE(r.financial_controller_approved_at, r.updated_at, r.created_at)
             END AS since
      FROM requisitions r
      LEFT JOIN projects p ON p.id = r.project_id
      WHERE r.company_id IN (${ids})
        AND lower(r.status) IN (${sql.join(statuses.map((s) => sql`${s}`), sql`, `)})`);
  }
  if (stages.includes("issue_po")) {
    parts.push(sql`
      SELECT 'purchase_order' AS kind, po.id, po.company_id, po.po_number AS number, 'po_pending' AS status,
             p.name AS project_name, r.requested_by_name, po.total_amount::text AS total_amount,
             r.delivery_date::text AS delivery_date,
             po.created_at AS since
      FROM purchase_orders po
      LEFT JOIN requisitions r ON r.id = po.requisition_id
      LEFT JOIN projects p ON p.id = r.project_id
      WHERE po.company_id IN (${ids}) AND lower(po.status) = 'pending'`);
  }
  if (stages.includes("qb_sync")) {
    // The SQL form of qbAttention() in shared/quickbooksFlag.ts.
    parts.push(sql`
      SELECT 'purchase_order' AS kind, po.id, po.company_id, po.po_number AS number, 'po_qb' AS status,
             p.name AS project_name, r.requested_by_name, po.total_amount::text AS total_amount,
             NULL::text AS delivery_date, -- already ordered
             COALESCE(po.issued_at, po.created_at) AS since
      FROM purchase_orders po
      LEFT JOIN requisitions r ON r.id = po.requisition_id
      LEFT JOIN projects p ON p.id = r.project_id
      WHERE po.company_id IN (${ids})
        AND po.status = 'issued'
        AND COALESCE(po.issued_at, po.created_at) >= ${QB_FLAG_FROM}::timestamp
        AND (po.qb_review IN ('mismatch', 'possible_duplicate')
          OR (po.qb_po_id IS NULL AND po.qb_sync_status IN ('not_sent', 'failed', 'skipped')))`);
  }
  if (!parts.length) return [];
  const orderBy = order === "needed_by" ? sql`delivery_date ASC NULLS LAST, since ASC NULLS LAST` : sql`since ASC NULLS LAST`;
  const query = sql`${sql.join(parts, sql` UNION ALL `)} ORDER BY ${orderBy} LIMIT ${limit}`;
  const result = await db.execute(query);
  const stageOf: Record<string, StageKey> = {
    pending: "contracts",
    contracts_approved: "fc",
    financial_controller_approved: "raise_po",
    po_pending: "issue_po",
    po_qb: "qb_sync",
  };
  return (result.rows as any[]).map((row) => ({
    kind: row.kind,
    id: Number(row.id),
    companyId: Number(row.company_id),
    stage: stageOf[row.status],
    number: String(row.number),
    projectName: row.project_name ?? null,
    requestedByName: row.requested_by_name ?? null,
    totalAmount: row.total_amount ?? null,
    deliveryDate: row.delivery_date ?? null,
    since: row.since ? new Date(row.since).toISOString() : null,
  }));
}

/** Everything waiting for this user, by company, with the items (soonest needed first). */
export async function outstandingForUser(user: Actor): Promise<OutstandingSummary & { items: OutstandingItem[] }> {
  const [companies, stages] = await Promise.all([getUserCompanySummaries(user.id, user.role ?? null), stagesFor(user)]);
  const items = await listOutstandingItems(companies.map((c) => c.id), stages, "needed_by");
  return { ...summarise(companies, stages, items), items };
}

// The header badge and sidebar ask often; a short per-user cache keeps that cheap.
const cache = new Map<string, { at: number; value: Awaited<ReturnType<typeof outstandingForUser>> }>();
const CACHE_MS = 20_000;
// Bumped on every invalidation, so counts read before a change are never cached after it.
let generation = 0;

async function cachedForUser(user: Actor) {
  const key = `${user.id}:${user.role ?? ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const startedAt = generation;
  const value = await outstandingForUser(user);
  if (startedAt !== generation) return value;
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
  return value;
}

/** Forget cached counts (call after a requisition or PO changes stage). */
export function invalidateOutstanding(): void {
  generation += 1;
  cache.clear();
}

/** After any successful change to a requisition or PO: drop cached counts and tell open screens. */
export function refreshOutstandingOnChange(req: any, res: any, next: () => void): void {
  if (req.method !== "GET" && /^\/api\/(requisitions|purchase-orders)(\/|$)/i.test(req.path)) {
    // Read now: the request's company context isn't guaranteed when "finish" fires.
    const companyId = maybeCompanyId();
    res.on("finish", () => {
      if (res.statusCode < 200 || res.statusCode >= 300) return;
      invalidateOutstanding();
      const broadcast = (global as any).broadcast;
      if (!broadcast || companyId === undefined) return;
      runWithCompany(companyId, () => {
        broadcast({ type: "requisition_updated" });
        broadcast({ type: "purchase_order_updated" });
      });
    });
  }
  next();
}

export function registerOutstandingRoutes(app: Express, isAuthenticated: any) {
  // Registered before the requisition and PO routes, so it sees all of their changes.
  app.use(refreshOutstandingOnChange);

  // Counts per company and stage, for the switcher, dashboard and sidebar.
  app.get("/api/outstanding", isAuthenticated, async (req: any, res) => {
    try {
      const { items: _items, ...summary } = await cachedForUser(req.user);
      res.json(summary);
    } catch (error) {
      console.error("Error loading outstanding work:", error);
      res.status(500).json({ message: "Failed to load outstanding work" });
    }
  });

  // Sends the signed-in user their digest now (to check what it looks like).
  app.post("/api/outstanding/digest-preview", isAuthenticated, async (req: any, res) => {
    try {
      const [{ buildDigestEmail }, { sendEmail }, { getAppBaseUrl }] = await Promise.all([
        import("./outstandingEmails"), import("./email"), import("./appUrl"),
      ]);
      const data = await outstandingForUser(req.user);
      const email = buildDigestEmail({ firstName: req.user.firstName, companies: data.companies, items: data.items, appUrl: getAppBaseUrl() });
      if (!email) return res.json({ message: "Nothing is waiting for you, so there's nothing to send." });
      const result = await sendEmail({ to: req.user.email, ...email, emailType: "outstanding_digest" });
      if (!result.success) return res.status(500).json({ message: "The email couldn't be queued" });
      res.json({ message: `Sent to ${req.user.email}.` });
    } catch (error) {
      console.error("Error sending digest preview:", error);
      res.status(500).json({ message: "Failed to send the digest" });
    }
  });

  // Every item, for the My work queue.
  app.get("/api/outstanding/items", isAuthenticated, async (req: any, res) => {
    try {
      const value = await cachedForUser(req.user);
      res.json({ stages: value.stages, companies: value.companies, items: value.items });
    } catch (error) {
      console.error("Error loading outstanding items:", error);
      res.status(500).json({ message: "Failed to load outstanding work" });
    }
  });
}
