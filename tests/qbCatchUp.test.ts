import { test } from "node:test";
import assert from "node:assert/strict";
import { comparePoToQuickBooks, findPossibleDuplicate, type QbPoRecord } from "../server/quickbooksCompare";

const line = (amount: number, customer = "C1") => ({
  DetailType: "ItemBasedExpenseLineDetail", Amount: amount, ItemBasedExpenseLineDetail: { CustomerRef: { value: customer } },
});
const qb = (over: Partial<QbPoRecord> = {}): QbPoRecord => ({
  Id: "10", VendorRef: { value: "V1" }, TxnDate: "2026-11-20", TotalAmt: 120,
  Line: [line(60), line(40), { DetailType: "SubTotalLineDetail", Amount: 100 }], ...over,
});

test("a matching PO has no differences (VAT and subtotal lines ignored)", () => {
  assert.deepEqual(comparePoToQuickBooks({ lines: [{ totalPrice: "60.00" }, { totalPrice: 40 }], qbCustomerId: "C1" }, qb()), []);
});

test("reports a different total, line count and customer", () => {
  const out = comparePoToQuickBooks({ lines: [{ totalPrice: 150 }], qbCustomerId: "C9" }, qb());
  assert.equal(out.length, 3);
  assert.match(out[0], /£100.00 in QuickBooks, £150.00 here/);
});

test("finds a similar PO: same vendor, total, within 7 days; never the one just linked", () => {
  const order = { vendorId: "V1", totalPence: 10000, date: "2026-11-22" };
  assert.equal(findPossibleDuplicate([qb({ Id: "11" })], order, "99")?.Id, "11");
  assert.equal(findPossibleDuplicate([qb({ Id: "99" })], order, "99"), null);
  assert.equal(findPossibleDuplicate([qb({ Id: "11", VendorRef: { value: "V2" } })], order, "99"), null);
  assert.equal(findPossibleDuplicate([qb({ Id: "11", TxnDate: "2026-12-30" })], order, "99"), null);
  assert.equal(findPossibleDuplicate([qb({ Id: "11", Line: [line(50)], TotalAmt: 60 })], order, "99"), null);
});
