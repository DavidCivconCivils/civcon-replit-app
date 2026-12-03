import { test } from "node:test";
import assert from "node:assert/strict";
import { qbReadiness } from "../shared/qbReadiness";

const ok = { supplierName: "Acme", vendorId: "9", projectName: "A1", projectQbCustomerId: "5", lines: [{ qbItemId: "1", qbAccountId: null, qbTaxCodeId: "S" }] };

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
  const r = qbReadiness({ ...ok, lines: [{ qbTaxCodeId: "S" }, { qbAccountId: "7", qbTaxCodeId: "S" }, { qbItemId: "2", qbTaxCodeId: "S" }] });
  assert.deepEqual(r.blocking, ["Line 1 has no Product/Service"]);
  assert.deepEqual(r.warnings, ["Line 2 uses a Category, not a Product/Service"]);
});

test("an order with no lines is blocked", () => {
  assert.equal(qbReadiness({ ...ok, lines: [] }).blocking.length, 1);
});

const lists = { items: new Set(["1"]), accounts: new Set(["7"]), classes: new Set(["3"]), taxCodes: new Set(["S"]) };
const blockingFor = (line: object, active: object = lists) => qbReadiness({ ...ok, lines: [line], lists: active }).blocking;

test("VAT is required, and Class when the company has Classes", () => {
  assert.deepEqual(blockingFor({ qbItemId: "1" }), ["Line 1 has no Class", "Line 1 has no VAT code"]);
  assert.deepEqual(blockingFor({ qbItemId: "1", qbTaxCodeId: "S" }, { ...lists, classes: new Set() }), []);
  assert.deepEqual(blockingFor({ qbItemId: "1" }, { classes: new Set(), taxCodes: new Set() }), []);
});

test("codes no longer active in QuickBooks count as missing", () => {
  assert.deepEqual(blockingFor({ qbItemId: "99", qbClassId: "99", qbTaxCodeId: "99" }), [
    "Line 1 has a Product/Service or account that is no longer active in QuickBooks",
    "Line 1 has a Class that is no longer active in QuickBooks",
    "Line 1 has a VAT code that is no longer active in QuickBooks",
  ]);
});

test("when the QuickBooks lists can't load, only presence is checked", () => {
  assert.deepEqual(blockingFor({ qbItemId: "99", qbTaxCodeId: "99" }, {}), []);
});
