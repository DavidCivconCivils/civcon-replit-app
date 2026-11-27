// One-off import of the old single-company Procon 24/7 procurement database into the
// Procon company of this app. Insert-only: no existing row is updated or deleted.
//
//   npx tsx scripts/migrate-procon-legacy.ts <env file>            dry run (rolled back)
//   npx tsx scripts/migrate-procon-legacy.ts <env file> --commit   write
//
// The env file (keep it outside the repo) holds OLD_DATABASE_URL and NEW_DATABASE_URL.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";

const COMPANY = { id: 3, name: "Procon 24/7", code: "PRO" };
const REQ_PREFIX = "PRO-"; // old REQ numbers all exist already under another company

const envPath = process.argv[2];
const commit = process.argv.includes("--commit");
if (!envPath) throw new Error("Usage: tsx scripts/migrate-procon-legacy.ts <env file> [--commit]");
const envText = readFileSync(envPath, "utf8");
function envUrl(key: string): string {
  const match = envText.match(new RegExp(`^\\s*${key}\\s*=\\s*["']?([^"'\\r\\n]+)`, "m"));
  if (!match) throw new Error(`${key} is missing from the env file`);
  return match[1].trim();
}

// Every value is read as the database's own text and written straight back, so dates,
// timestamps, decimals, arrays and JSON are copied exactly.
const rawTypes = { getTypeParser: () => (value: string) => value };
const source = new pg.Client({ connectionString: envUrl("OLD_DATABASE_URL"), ssl: true, types: rawTypes as any });
const target = new pg.Client({ connectionString: envUrl("NEW_DATABASE_URL"), ssl: true, types: rawTypes as any });

type Row = Record<string, any>;
type IdMap = Map<string, string>;
const inserted: Record<string, string[]> = {};
const columnCache = new Map<string, Set<string>>();

const read = async (sql: string): Promise<Row[]> => (await source.query(sql)).rows;
const query = async (sql: string, params: unknown[] = []): Promise<Row[]> => (await target.query(sql, params)).rows;

async function columns(table: string): Promise<Set<string>> {
  if (!columnCache.has(table)) {
    const rows = await query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1", [table]);
    columnCache.set(table, new Set(rows.map((r) => r.column_name)));
  }
  return columnCache.get(table)!;
}

/** Inserts the values whose column exists in the target and returns the new id. */
async function insert(table: string, values: Row): Promise<string> {
  const known = await columns(table);
  const keys = Object.keys(values).filter((k) => known.has(k));
  const [row] = await query(
    `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")})
     VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
    keys.map((k) => values[k]));
  (inserted[table] ??= []).push(row.id);
  return row.id;
}

/** A new id for an old foreign key. Throws rather than silently dropping a link. */
function link(map: IdMap, oldId: string | null, what: string): string | null {
  if (oldId == null) return null;
  const newId = map.get(oldId);
  if (!newId) throw new Error(`No imported ${what} for old id ${oldId}`);
  return newId;
}

/** Copies a table row by row; `change` returns the columns that differ from the old row. */
async function copy(table: string, change: (row: Row) => Row, from = table): Promise<IdMap> {
  const map: IdMap = new Map();
  for (const row of await read(`SELECT * FROM "${from}" ORDER BY id`)) {
    const { id, ...rest } = row;
    map.set(id, await insert(table, { ...rest, ...change(row) }));
  }
  return map;
}

// Rows that must come out of the import exactly as they went in.
const UNTOUCHED: [string, string][] = [
  ...["projects", "suppliers", "subcontractors", "vehicles", "requisitions", "purchase_orders",
    "purchase_order_audit_trail", "emergency_pos", "notifications", "quickbooks_tokens", "employees"]
    .map((t): [string, string] => [t, `SELECT t.* FROM "${t}" t WHERE t.company_id <> ${COMPANY.id}`]),
  ["user_companies", `SELECT t.* FROM user_companies t WHERE t.company_id <> ${COMPANY.id}`],
  ["companies", "SELECT t.* FROM companies t"],
  ...([["project_delivery_addresses", "projects", "project_id"], ["project_preferred_suppliers", "projects", "project_id"],
    ["supplier_depots", "suppliers", "supplier_id"], ["supplier_items", "suppliers", "supplier_id"],
    ["supplier_audit_trail", "suppliers", "supplier_id"], ["requisition_items", "requisitions", "requisition_id"]])
    .map(([t, parent, fk]): [string, string] =>
      [t, `SELECT t.* FROM "${t}" t JOIN "${parent}" p ON p.id = t."${fk}" WHERE p.company_id <> ${COMPANY.id}`]),
];

async function fingerprint(sql: string): Promise<string> {
  const [row] = await query(
    `SELECT count(*) AS n, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS hash FROM (${sql}) x`);
  return `${row.n}:${row.hash}`;
}

async function assertTargetCompany() {
  const [company] = await query("SELECT name, code FROM companies WHERE id = $1", [COMPANY.id]);
  if (company?.name !== COMPANY.name || company?.code !== COMPANY.code) {
    throw new Error(`Company ${COMPANY.id} is not ${COMPANY.name} (${COMPANY.code}); stopping`);
  }
  for (const table of ["projects", "suppliers", "requisitions", "purchase_orders", "emergency_pos", "vehicles"]) {
    const [{ n }] = await query(`SELECT count(*) AS n FROM "${table}" WHERE company_id = $1`, [COMPANY.id]);
    if (Number(n) > 0) throw new Error(`${COMPANY.name} already has ${n} rows in ${table}; stopping to avoid a double import`);
  }
}

/** Matches people by email. Existing accounts are left as they are and only gain Procon access. */
async function importUsers(): Promise<IdMap> {
  const map: IdMap = new Map();
  for (const user of await read("SELECT * FROM users ORDER BY email")) {
    const [match] = await query("SELECT id FROM users WHERE lower(email) = lower($1)", [user.email]);
    let id: string = match?.id;
    if (!id) {
      const [taken] = await query("SELECT 1 FROM users WHERE id = $1", [user.id]);
      const role = ["admin", "finance", "requester"].includes(user.role) ? user.role : "requester";
      id = await insert("users", { ...user, id: taken ? randomUUID() : user.id, role });
      console.log(`  new account:      ${user.email} (${user.role} -> ${role})`);
    }
    map.set(user.id, id);
    const added = await query(
      "INSERT INTO user_companies (user_id, company_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING user_id",
      [id, COMPANY.id]);
    if (added.length) (inserted.user_companies ??= []).push(id);
    if (match) console.log(`  existing account: ${user.email} (${added.length ? "Procon access added" : "already had Procon access"})`);
  }
  return map;
}

function requisitionNotes(row: Row, otherMethod: boolean): string | null {
  const notes = [row.delivery_instructions?.trim()];
  if (row.reg?.trim()) notes.push(`Vehicle / reg: ${row.reg.trim()}`);
  if (otherMethod && row.delivery_method_other?.trim()) notes.push(`Delivery method: ${row.delivery_method_other.trim()}`);
  return notes.filter(Boolean).join("\n") || null;
}

function deliveryMethod(row: Row): string {
  if (row.delivery_method === "collection") return "collected";
  if (row.delivery_method !== "other") return row.delivery_method;
  return /issue of po/i.test(row.delivery_method_other ?? "") ? "issue_po" : "delivered";
}

async function importData() {
  const company_id = COMPANY.id;
  const users = await importUsers();
  const user = (id: string | null) => link(users, id, "user");

  const projects = await copy("projects", (r) => ({ company_id, user_id: user(r.user_id) }));
  const addresses = await copy("project_delivery_addresses", (r) => ({ project_id: link(projects, r.project_id, "project") }));
  const suppliers = await copy("suppliers", (r) => ({ company_id, user_id: user(r.user_id), created_by: user(r.created_by) }));
  const supplier = (id: string | null) => link(suppliers, id, "supplier");
  const depots = await copy("supplier_depots", (r) => ({ supplier_id: supplier(r.supplier_id) }));
  const depot = (id: string | null) => link(depots, id, "supplier depot");
  await copy("supplier_items", (r) => ({ supplier_id: supplier(r.supplier_id) }));
  await copy("supplier_audit_trail", (r) => ({ supplier_id: supplier(r.supplier_id), user_id: user(r.user_id) }));
  await copy("project_preferred_suppliers", (r) => ({
    project_id: link(projects, r.project_id, "project"), supplier_id: supplier(r.supplier_id),
  }));

  // The old "fleet" table is the list in use; this app calls it vehicles.
  await copy("vehicles", (r) => ({
    company_id, registration: r.registration_number, driver: r.driver_name,
    notes: [r.notes, r.vehicle_type && `Type: ${r.vehicle_type}`].filter(Boolean).join("\n") || null,
  }), "fleet");

  const requisitions = await copy("requisitions", (r) => ({
    company_id,
    requisition_number: `${REQ_PREFIX}${r.requisition_number}`,
    project_id: link(projects, r.project_id, "project"),
    supplier_id: supplier(r.supplier_id),
    supplier_depot_id: depot(r.supplier_depot_id),
    project_delivery_address_id: link(addresses, r.project_delivery_address_id, "delivery address"),
    requested_by_id: user(r.requested_by_id),
    contracts_approved_by_id: user(r.contracts_approved_by_id),
    status: r.status.toLowerCase(),
    delivery_method: deliveryMethod(r),
    delivery_instructions: requisitionNotes(r, r.delivery_method === "other"),
  }));
  const requisition = (id: string | null) => link(requisitions, id, "requisition");
  await copy("requisition_items", (r) => ({ requisition_id: requisition(r.requisition_id) }));

  const orders = await copy("purchase_orders", (r) => ({
    company_id, requisition_id: requisition(r.requisition_id), approved_by_id: user(r.approved_by_id),
  }));
  await copy("purchase_order_audit_trail", (r) => ({
    company_id,
    purchase_order_id: orders.get(r.purchase_order_id) ?? null, // may refer to a deleted order
    requisition_id: requisitions.get(r.requisition_id) ?? null,
    performed_by: user(r.performed_by),
  }));

  await copy("emergency_pos", (r) => ({
    company_id,
    project_id: link(projects, r.project_id, "project"),
    supplier_id: supplier(r.supplier_id),
    supplier_depot_id: depot(r.supplier_depot_id),
    created_by_id: user(r.created_by_id),
    reconciled_by_id: user(r.reconciled_by_id),
  }));
  await copy("subcontractors", () => ({ company_id }));
  const [{ n }] = await read("SELECT count(*) AS n FROM subcontractor_certifications");
  if (Number(n) > 0) throw new Error("Old data now has subcontractor certifications, which this script does not map");
}

/** Compares row counts and money totals between the old data and what was imported. */
async function reconcile() {
  console.log("\nTable                          old   imported");
  for (const table of ["projects", "project_delivery_addresses", "suppliers", "supplier_depots", "supplier_items",
    "supplier_audit_trail", "project_preferred_suppliers", "vehicles", "requisitions", "requisition_items",
    "purchase_orders", "purchase_order_audit_trail", "emergency_pos", "subcontractors"]) {
    const [{ n }] = await read(`SELECT count(*) AS n FROM "${table === "vehicles" ? "fleet" : table}"`);
    const done = inserted[table]?.length ?? 0;
    console.log(table.padEnd(30), String(n).padStart(4), String(done).padStart(8));
    if (Number(n) !== done) throw new Error(`Count mismatch in ${table}`);
  }
  for (const [table, amount] of [["requisitions", "total_amount"], ["purchase_orders", "total_amount"], ["emergency_pos", "estimated_cost"]]) {
    const [before] = await read(`SELECT coalesce(sum(${amount}), 0) AS s FROM ${table}`);
    const [after] = await query(`SELECT coalesce(sum(${amount}), 0) AS s FROM ${table} WHERE company_id = $1`, [COMPANY.id]);
    console.log(`${table} value: old ${before.s}, imported ${after.s}`);
    if (before.s !== after.s) throw new Error(`Value mismatch in ${table}`);
  }
}

async function main() {
  await source.connect();
  await target.connect();
  // One consistent snapshot of each side. The old database cannot be written to.
  await source.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  await target.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  try {
    await assertTargetCompany();
    const before: string[] = [];
    for (const [, sql] of UNTOUCHED) before.push(await fingerprint(sql));
    const usersSql = "SELECT t.* FROM users t";
    const existingIds = (await query("SELECT id FROM users")).map((r) => r.id);
    const usersBefore = await fingerprint(usersSql);

    console.log(`${commit ? "IMPORT" : "DRY RUN"} into ${COMPANY.name} (company ${COMPANY.id})\n`);
    await importData();
    await reconcile();

    for (const [i, [table, sql]] of UNTOUCHED.entries()) {
      if (await fingerprint(sql) !== before[i]) throw new Error(`Other companies' rows changed in ${table}`);
    }
    const ids = existingIds.map((id) => `'${id.replace(/'/g, "''")}'`).join(",");
    if (await fingerprint(`${usersSql} WHERE t.id IN (${ids})`) !== usersBefore) throw new Error("An existing user changed");
    console.log(`\nVerified: other companies' rows and existing user accounts are unchanged (${UNTOUCHED.length + 1} checks).`);

    if (!commit) {
      await target.query("ROLLBACK");
      console.log("Dry run complete. Everything was rolled back; nothing was saved.");
      return;
    }
    // A record of every new row, kept beside the env file, in case the import must be undone.
    const manifest = join(dirname(resolve(envPath)), "procon-migration-manifest.json");
    writeFileSync(manifest, JSON.stringify({ companyId: COMPANY.id, inserted }, null, 2));
    await target.query("COMMIT");
    console.log(`Committed. Inserted row ids saved to ${manifest}`);
  } catch (error) {
    await target.query("ROLLBACK");
    console.error("Nothing was saved.");
    throw error;
  } finally {
    await source.query("ROLLBACK");
    await source.end();
    await target.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
