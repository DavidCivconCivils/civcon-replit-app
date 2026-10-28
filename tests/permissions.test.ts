import { test } from "node:test";
import assert from "node:assert/strict";
import { can, canCancelRequisition, canViewRequisition, isOpenRequisitionStatus } from "../shared/permissions";
import { requisitionRequestSchema, sumItemTotals, purchaseOrderEditSchema } from "../shared/schema";
import { getRequisitionActions } from "../client/src/components/requisitions/requisitionHelpers";

// errorLogger imports the DB module, which needs a URL; no connection is made by these tests.
process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:1/test";
const { redact } = await import("../server/errorLogger");

test("each approval stage is limited to its roles", () => {
  assert.equal(can("contracts_manager", "approveContracts"), true);
  assert.equal(can("financial_controller", "approveContracts"), false);
  assert.equal(can("financial_controller", "approveFinancialController"), true);
  assert.equal(can("finance", "approveFinancialController"), false);
  assert.equal(can("finance", "approveFinal"), true);
  assert.equal(can("requester", "approveFinal"), false);
  for (const capability of ["approveContracts", "approveFinancialController", "approveFinal"] as const) {
    assert.equal(can("admin", capability), true);
  }
});

test("requesters can't manage POs or master data", () => {
  for (const capability of ["managePurchaseOrders", "editMasterData", "deleteMasterData", "viewReports", "viewEmailTracking", "admin"] as const) {
    assert.equal(can("requester", capability), false, capability);
  }
  assert.equal(can(undefined, "approveFinal"), false);
  assert.equal(can("operations", "viewAllProcurement"), false); // not a real role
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

test("viewing other people's requisitions needs a management role", () => {
  assert.equal(canViewRequisition("requester", true), true);
  assert.equal(canViewRequisition("requester", false), false);
  assert.equal(canViewRequisition("site_manager", false), false);
  assert.equal(canViewRequisition("contracts_manager", false), true);
});

test("approve buttons follow stage, role and segregation of duties", () => {
  const cm = { id: "cm", role: "contracts_manager" };
  const fc = { id: "fc", role: "financial_controller" };
  assert.equal(getRequisitionActions({ status: "pending", requestedById: "req" }, cm).approvalStage, "contracts");
  assert.equal(getRequisitionActions({ status: "pending", requestedById: "cm" }, cm).approvalStage, null, "own requisition");
  assert.equal(getRequisitionActions({ status: "contracts_approved", requestedById: "req" }, cm).approvalStage, null, "wrong stage for role");
  assert.equal(getRequisitionActions({ status: "contracts_approved", requestedById: "req", contractsApprovedById: "fc" }, fc).approvalStage, null, "approved previous stage");
  assert.equal(getRequisitionActions({ status: "contracts_approved", requestedById: "req", contractsApprovedById: "cm" }, fc).approvalStage, "financial_controller");
  assert.equal(getRequisitionActions({ status: "financial_controller_approved", requestedById: "req", financialControllerApprovedById: "fc" }, fc).approvalStage, null, "did the FC stage");
  const admin = { id: "admin", role: "admin" };
  assert.equal(getRequisitionActions({ status: "pending", requestedById: "admin" }, admin).approvalStage, "contracts", "admin may self-approve");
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

test("PO edits can't change status or number", () => {
  const parsed = purchaseOrderEditSchema.parse({ orderNumber: "S-1", status: "issued", poNumber: "PO-1" });
  assert.deepEqual(parsed, { orderNumber: "S-1" });
});

test("redact removes credentials at any depth", () => {
  const out = redact({ email: "a@b.c", password: "secret", nested: { newPassword: "x", items: [{ apiKey: "k" }] }, headers: { cookie: "connect.sid=s" } }) as any;
  assert.equal(out.email, "a@b.c");
  assert.equal(out.password, "[redacted]");
  assert.equal(out.nested.newPassword, "[redacted]");
  assert.equal(out.nested.items[0].apiKey, "[redacted]");
  assert.equal(out.headers.cookie, "[redacted]");
});
