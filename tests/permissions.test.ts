import { test } from "node:test";
import assert from "node:assert/strict";
import { PERMISSIONS, ROLES, canCancelRequisition, hasFullAccess, isDeveloper, isGrantedByDefault, isOpenRequisitionStatus, requisitionAlreadyMovedOn, resolveRolePermissions } from "../shared/permissions";
import { requisitionRequestSchema, sumItemTotals } from "../shared/schema";
import { getRequisitionActions } from "../client/src/components/requisitions/requisitionHelpers";

// errorLogger imports the DB module, which needs a URL; no connection is made by these tests.
process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:1/test";
process.env.DEV_DATABASE_URL ??= process.env.DATABASE_URL;
const { redact } = await import("../server/errorLogger");

// usePermissions().can for a role holding only its default permissions.
const defaultsFor = (role: string) => (key: string) => isGrantedByDefault(role, key);

test("each approval stage is limited to its roles by default", () => {
  assert.equal(isGrantedByDefault("contracts_manager", "requisitions.approve_contracts"), true);
  assert.equal(isGrantedByDefault("financial_controller", "requisitions.approve_contracts"), false);
  assert.equal(isGrantedByDefault("financial_controller", "requisitions.approve_financial"), true);
  assert.equal(isGrantedByDefault("finance", "requisitions.approve_financial"), false);
  assert.equal(isGrantedByDefault("finance", "requisitions.raise_po"), true);
  assert.equal(isGrantedByDefault("requester", "requisitions.raise_po"), false);
  for (const key of ["requisitions.approve_contracts", "requisitions.approve_financial", "requisitions.raise_po"]) {
    assert.equal(isGrantedByDefault("admin", key), true);
  }
});

test("requesters can't manage POs, master data or administration by default", () => {
  for (const key of ["purchase_orders.create", "purchase_orders.edit", "purchase_orders.delete", "projects.edit", "suppliers.delete", "email_tracking.view", "users.manage"]) {
    assert.equal(isGrantedByDefault("requester", key), false, key);
  }
  assert.equal(isGrantedByDefault("operations", "requisitions.view_all"), false); // not a real role
  assert.equal(isGrantedByDefault("finance", "no.such.permission"), false);
});

test("overrides change a role's permissions, except admin-only ones", () => {
  const granted = resolveRolePermissions("requester", { "projects.edit": true, "users.manage": true, "requisitions.create": false });
  assert.equal(granted.has("projects.edit"), true);
  assert.equal(granted.has("users.manage"), false, "admin-only can't be delegated");
  assert.equal(granted.has("requisitions.create"), false);
  assert.equal(resolveRolePermissions("admin", { "projects.edit": false }).has("projects.edit"), true, "admin always holds everything");
});

test("cancel only while open, by the owner or admin", () => {
  assert.equal(canCancelRequisition("requester", true, "pending"), true);
  assert.equal(canCancelRequisition("requester", false, "pending"), false);
  assert.equal(canCancelRequisition("admin", false, "contracts_approved"), true);
  assert.equal(canCancelRequisition("requester", true, "processed"), false);
  assert.equal(canCancelRequisition("admin", false, "approved"), false);
  assert.equal(isOpenRequisitionStatus("Pending"), true);
  assert.equal(isOpenRequisitionStatus("rejected"), false);
});

test("approve buttons follow stage and permission", () => {
  const cm = { id: "cm", role: "contracts_manager" };
  const fc = { id: "fc", role: "financial_controller" };
  const actions = (req: Parameters<typeof getRequisitionActions>[0], user: { id: string; role: string }) =>
    getRequisitionActions(req, user, defaultsFor(user.role));
  assert.equal(actions({ status: "pending", requestedById: "req" }, cm).approvalStage, "contracts");
  assert.equal(actions({ status: "pending", requestedById: "cm" }, cm).approvalStage, "contracts", "may approve own requisition");
  assert.equal(actions({ status: "contracts_approved", requestedById: "req" }, cm).approvalStage, null, "wrong stage for role");
  assert.equal(actions({ status: "contracts_approved", requestedById: "req", contractsApprovedById: "fc" }, fc).approvalStage, "financial_controller", "may approve more than one stage");
  assert.equal(actions({ status: "contracts_approved", requestedById: "req", contractsApprovedById: "cm" }, fc).approvalStage, "financial_controller");
  assert.equal(actions({ status: "financial_controller_approved", requestedById: "req", financialControllerApprovedById: "fc" }, fc).approvalStage, "final", "FC may also raise the PO");
  assert.equal(actions({ status: "financial_controller_approved", requestedById: "req", financialControllerApprovedById: "fc" }, { id: "fin", role: "finance" }).approvalStage, "final", "finance raises the PO");
  const admin = { id: "admin", role: "admin" };
  assert.equal(actions({ status: "pending", requestedById: "admin" }, admin).approvalStage, "contracts", "admin may self-approve");
});

test("requisition requests can't carry status, approvals or totals", () => {
  const parsed = requisitionRequestSchema.parse({
    projectId: 1, supplierId: 2, requestDate: "2026-10-28", deliveryDate: "2026-11-02",
    deliveryAddress: "Site", deliveryMethod: "delivered",
    items: [{ description: "Hose", quantity: 2, unit: "m", unitPrice: 5, totalPrice: 10 }],
    status: "approved", contractsApprovedById: "x", financialControllerApprovedByName: "x", totalAmount: "1.00", requestedById: "someone",
  });
  for (const key of ["status", "contractsApprovedById", "financialControllerApprovedByName", "totalAmount", "requestedById"]) {
    assert.equal(key in parsed, false, key);
  }
  assert.throws(() => requisitionRequestSchema.parse({ projectId: 1, requestDate: "2026-10-28", deliveryDate: "2026-11-02", deliveryAddress: "x", items: [] }));
});

test("item totals are summed in pence", () => {
  assert.equal(sumItemTotals([{ totalPrice: 0.1 }, { totalPrice: 0.2 }]), "0.30");
  assert.equal(sumItemTotals([{ totalPrice: "25" }, { totalPrice: "4.40" }]), "29.40");
  assert.equal(sumItemTotals([]), "0.00");
});

test("redact removes credentials at any depth", () => {
  const out = redact({ email: "a@b.c", password: "secret", nested: { newPassword: "x", items: [{ apiKey: "k" }] }, headers: { cookie: "connect.sid=s" } }) as any;
  assert.equal(out.email, "a@b.c");
  assert.equal(out.password, "[redacted]");
  assert.equal(out.nested.newPassword, "[redacted]");
  assert.equal(out.nested.items[0].apiKey, "[redacted]");
  assert.equal(out.headers.cookie, "[redacted]");
});

test("developer holds every permission, including administrator-only ones, and can't be restricted", () => {
  const all = resolveRolePermissions("developer", { "users.manage": false, "issues.report": false });
  assert.equal(all.size, PERMISSIONS.length);
  assert.ok(all.has("permissions.manage"));
  assert.ok(all.has("system.maintenance"));
  assert.ok(hasFullAccess("developer") && hasFullAccess("admin") && !hasFullAccess("finance"));
  assert.ok(isDeveloper("developer") && !isDeveloper("admin"));
  assert.equal(canCancelRequisition("developer", false, "pending"), true);
});

test("every role can report issues by default", () => {
  for (const role of ROLES) assert.ok(isGrantedByDefault(role, "issues.report"), role);
});

test("a requisition that already moved on is reported as such, not as missing permission", () => {
  assert.equal(requisitionAlreadyMovedOn("contracts_approved", "pending"), null);
  assert.match(requisitionAlreadyMovedOn("contracts_approved", "contracts_approved") ?? "", /already moved on/);
  assert.match(requisitionAlreadyMovedOn("contracts_approved", "cancelled") ?? "", /cancelled/);
  assert.equal(requisitionAlreadyMovedOn("rejected", "pending"), null);
  assert.match(requisitionAlreadyMovedOn("rejected", "rejected") ?? "", /already rejected/);
});

test("only finance, the financial controller and full-access roles can move a PO to another project", () => {
  const allowed = ROLES.filter((role) => isGrantedByDefault(role, "purchase_orders.change_project"));
  assert.deepEqual([...allowed].sort(), ["admin", "developer", "finance", "financial_controller"]);
});
