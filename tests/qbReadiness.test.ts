import { test } from "node:test";
import assert from "node:assert/strict";
import { qbReadiness } from "../shared/qbReadiness";

const ok = { supplierName: "Acme", vendorId: "9", projectName: "A1", projectQbCustomerId: "5", lines: [{ qbItemId: "1", qbAccountId: null }] };

test("a fully linked and coded order is ready", () => {
  assert.deepEqual(qbReadiness(ok), { blocking: [], warnings: [] });
});

test("unlinked supplier and project block", () => {
  const r = qbReadiness({ ...ok, vendorId: null, projectQbCustomerId: null });
  assert.equal(r.blocking.length, 2);
});

test("a subcontractor order with no QuickBooks supplier is blocked", () => {
  assert.equal(qbReadiness({ ...ok, supplierName: null, vendorId: null }).blocking.length, 1);
});

test("a line with no code blocks; a Category only warns", () => {
  const r = qbReadiness({ ...ok, lines: [{}, { qbAccountId: "7" }, { qbItemId: "2" }] });
  assert.deepEqual(r.blocking, ["Line 1 has no Product/Service"]);
  assert.deepEqual(r.warnings, ["Line 2 uses a Category, not a Product/Service"]);
});

test("an order with no lines is blocked", () => {
  assert.equal(qbReadiness({ ...ok, lines: [] }).blocking.length, 1);
});
