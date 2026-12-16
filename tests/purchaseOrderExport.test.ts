import test from "node:test";
import assert from "node:assert/strict";
import { columnWidths, purchaseOrderExportRow } from "../client/src/components/orders/purchaseOrderExportRows";

const source = {
  po: {
    poNumber: "PO-1", status: "issued", issueDate: "2026-12-03", totalAmount: "30.00",
    createdAt: "2026-12-03T12:00:00Z", issuedAt: "2026-12-03T13:00:00Z", issuedByName: "Fran",
    project: { name: "A project with a rather long name", contractNumber: "C1" }, supplier: { name: "Acme" },
  },
  requisition: {
    requisitionNumber: "REQ-1", requestedByName: "Sam", createdAt: "2026-12-01T09:00:00Z",
    contractsApprovedAt: "2026-12-01T12:00:00Z", financialControllerApprovedAt: "2026-12-03T12:00:00Z",
    deliveryMethod: "collected", deliveryAddress: "stale address", deliveryDate: "2026-12-10",
  },
  item: { description: "Cement", quantity: "3", unit: "bag", unitPrice: "10", totalPrice: "30" },
  email: null,
};

test("the Excel export carries the order, approval and delivery columns", () => {
  const row = purchaseOrderExportRow(source);
  assert.equal(row["PO Number"], "PO-1");
  assert.equal(row["Project Contract"], "C1");
  assert.equal(row["Requested By"], "Sam");
  assert.deepEqual([row["CM Took"], row["FC Took"], row["PO Raise Took"]], ["3 hours", "2 days", "1 hour"]);
  assert.equal(row["Delivery Address"], "", "a collection has no delivery address");
  assert.equal(row["Line Total"], "£30.00");
});

test("a row without its requisition still has every column", () => {
  const bare = purchaseOrderExportRow({ ...source, requisition: null });
  assert.deepEqual(Object.keys(bare), Object.keys(purchaseOrderExportRow(source)));
});

test("columns are as wide as their longest value", () => {
  const rows = [purchaseOrderExportRow(source)];
  const widths = columnWidths(rows);
  assert.equal(widths.length, Object.keys(rows[0]).length);
  assert.equal(widths[Object.keys(rows[0]).indexOf("Project")].wch, source.po.project.name.length + 2);
});
