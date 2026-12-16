import { test } from "node:test";
import assert from "node:assert/strict";
import { tallyCoding, extractQbLines, matchVendors, suggestQbCustomers, normaliseName, carryOverCoding, pickAdoptablePo, itemCodingSchema } from "../server/quickbooksCoding";
import { buildQuickBooksPurchaseOrder, qbDocNumber, findRequisitionCustomField, type PoBuildInput } from "../server/quickbooksPoBuilder";
import { isGrantedByDefault } from "../shared/permissions";

// ===== Coding suggestions =====
test("tallyCoding picks the most frequent value per field", () => {
  const result = tallyCoding([], [
    { accountId: "10", classId: "1", taxCodeId: "S" },
    { accountId: "20", classId: "1", taxCodeId: "S" },
    { accountId: "20", classId: "2", taxCodeId: "Z" },
    { accountId: "20", classId: "1", taxCodeId: "S" },
  ]);
  assert.deepEqual(result, { itemId: null, accountId: "20", classId: "1", taxCodeId: "S" });
});

test("tallyCoding prefers the portal's own history and falls back to QuickBooks per field", () => {
  const result = tallyCoding(
    [{ accountId: "5", classId: null, taxCodeId: null }],
    [{ accountId: "20", classId: "1", taxCodeId: "S" }],
  );
  assert.deepEqual(result, { itemId: null, accountId: "5", classId: "1", taxCodeId: "S" });
});

test("tallyCoding returns nulls when there is no history, and the first-seen value wins a tie", () => {
  assert.deepEqual(tallyCoding([], []), { itemId: null, accountId: null, classId: null, taxCodeId: null });
  assert.equal(tallyCoding([{ accountId: "newest" }, { accountId: "older" }], []).accountId, "newest");
});

test("extractQbLines reads expense-line coding and ignores other line types", () => {
  const lines = extractQbLines([
    { Line: [
      { DetailType: "AccountBasedExpenseLineDetail", AccountBasedExpenseLineDetail: { AccountRef: { value: "7" }, ClassRef: { value: "2" }, TaxCodeRef: { value: "S" } } },
      { DetailType: "SubTotalLineDetail" },
    ] },
    { Line: [{ AccountBasedExpenseLineDetail: { AccountRef: { value: "9" } } }] },
    {},
  ]);
  assert.deepEqual(lines, [
    { itemId: null, accountId: "7", classId: "2", taxCodeId: "S" },
    { itemId: null, accountId: "9", classId: null, taxCodeId: null },
  ]);
});

// ===== Vendor matching =====
test("normaliseName ignores case, punctuation and company suffixes", () => {
  assert.equal(normaliseName("Travis Perkins Ltd."), normaliseName("TRAVIS PERKINS LIMITED"));
  assert.equal(normaliseName("Smith & Sons (UK) Ltd"), normaliseName("smith and sons"));
});

test("matchVendors links a single clear name match and skips already-linked suppliers", () => {
  const { confident, review } = matchVendors(
    [
      { id: 1, name: "Travis Perkins Ltd" },
      { id: 2, name: "Already Linked", qbVendorId: "99" },
    ],
    [{ id: "50", name: "TRAVIS PERKINS" }, { id: "99", name: "Already Linked" }],
  );
  assert.deepEqual(confident, [{ supplierId: 1, vendorId: "50" }]);
  assert.deepEqual(review, []);
});

test("matchVendors falls back to email when the name differs", () => {
  const { confident } = matchVendors(
    [{ id: 1, name: "Aggregates Direct", email: "Accounts@Agg.example" }],
    [{ id: "7", name: "AD Holdings", email: "accounts@agg.example" }],
  );
  assert.deepEqual(confident, [{ supplierId: 1, vendorId: "7" }]);
});

test("matchVendors sends ambiguous, partial and missing matches to review", () => {
  const { confident, review } = matchVendors(
    [
      { id: 1, name: "Acme" },
      { id: 2, name: "Acme Plant Hire" },
      { id: 3, name: "Nothing Like It" },
    ],
    [
      { id: "1", name: "Acme" },
      { id: "2", name: "ACME Ltd" },
      { id: "3", name: "Acme Plant Hire Services" },
    ],
  );
  assert.deepEqual(confident, []);
  assert.deepEqual(review.map((r) => r.supplierId), [1, 2, 3]);
  assert.equal(review[0].candidates.length, 2); // two vendors normalise to "acme"
  // Partial matches are only suggestions for a person to choose from, so overlap is fine.
  assert.ok(review[1].candidates.some((v) => v.id === "3"));
  assert.equal(review[2].candidates.length, 0);
});

test("matchVendors never auto-links two suppliers to the same vendor", () => {
  const { confident, review } = matchVendors(
    [{ id: 1, name: "Acme Ltd" }, { id: 2, name: "ACME Limited" }],
    [{ id: "5", name: "Acme" }],
  );
  assert.deepEqual(confident, []);
  assert.equal(review.length, 2);
});

// ===== PO payload =====
const baseInput = (): PoBuildInput => ({
  po: { poNumber: "PO-0001", issueDate: "2026-11-16" },
  requisition: { number: "REQ-0001", customFieldId: null },
  items: [
    { description: "Type 1 stone", quantity: "10.000", unit: "tonne", unitPrice: "25.50", totalPrice: "255.00", qbAccountId: "70", qbClassId: "3", qbTaxCodeId: "S" },
    { description: "Delivery", quantity: "1", unit: "each", unitPrice: "40.00", totalPrice: "40.00", qbAccountId: "71", qbClassId: null, qbTaxCodeId: null },
  ],
  supplier: { name: "Travis Perkins", qbVendorId: "50" },
  project: { name: "Site 42", qbCustomerId: "88" },
  deliveryAddress: "1 High Street, Leeds, LS1 1AA",
});

test("buildQuickBooksPurchaseOrder maps vendor, project and per-line coding", () => {
  const { payload, missing } = buildQuickBooksPurchaseOrder(baseInput());
  assert.deepEqual(missing, []);
  const p = payload as any;
  assert.deepEqual(p.VendorRef, { value: "50" });
  assert.equal(p.DocNumber, "PO-0001");
  assert.equal(p.TxnDate, "2026-11-16");
  assert.equal(p.GlobalTaxCalculation, "TaxExcluded");
  assert.equal(p.PrivateNote, "REQ-0001");
  assert.equal(p.Memo, undefined); // the internal note is not vendor-facing
  assert.deepEqual(p.ShipAddr, { Line1: "1 High Street", Line2: "Leeds", Line3: "LS1 1AA" });

  const [first, second] = p.Line;
  assert.equal(first.Amount, 255);
  assert.match(first.Description, /Type 1 stone \(10 tonne @ 25\.50\)/);
  assert.deepEqual(first.AccountBasedExpenseLineDetail, {
    AccountRef: { value: "70" },
    CustomerRef: { value: "88" },
    ClassRef: { value: "3" },
    TaxCodeRef: { value: "S" },
  });
  // Class and VAT are omitted when not set, not sent as empty references.
  assert.deepEqual(Object.keys(second.AccountBasedExpenseLineDetail).sort(), ["AccountRef", "CustomerRef"]);
});

test("buildQuickBooksPurchaseOrder puts a line with a Product/Service under Item details", () => {
  const input = baseInput();
  input.items[0].qbItemId = "900";
  input.items[1].qbAccountId = null;
  input.items[1].qbItemId = "901";
  const { payload, missing } = buildQuickBooksPurchaseOrder(input);
  assert.deepEqual(missing, []);
  const [first, second] = (payload as any).Line;
  assert.equal(first.DetailType, "ItemBasedExpenseLineDetail");
  assert.equal(first.Amount, 255);
  assert.equal(first.Description, "Type 1 stone");
  assert.equal(first.AccountBasedExpenseLineDetail, undefined);
  assert.deepEqual(first.ItemBasedExpenseLineDetail, {
    ItemRef: { value: "900" },
    Qty: 10,
    UnitPrice: 25.5,
    CustomerRef: { value: "88" },
    ClassRef: { value: "3" },
    TaxCodeRef: { value: "S" },
  });
  assert.deepEqual(second.ItemBasedExpenseLineDetail.ItemRef, { value: "901" });
});

test("extractQbLines reads item-based lines too", () => {
  const lines = extractQbLines([{ Line: [{ ItemBasedExpenseLineDetail: { ItemRef: { value: "9" }, ClassRef: { value: "2" } } }] }]);
  assert.deepEqual(lines, [{ itemId: "9", accountId: null, classId: "2", taxCodeId: null }]);
});

test("buildQuickBooksPurchaseOrder reports what is missing instead of building", () => {
  const input = baseInput();
  input.supplier = { name: "Travis Perkins", qbVendorId: null };
  input.project = { name: "Site 42", qbCustomerId: null };
  input.items[1].qbAccountId = null;
  const { payload, missing } = buildQuickBooksPurchaseOrder(input);
  assert.equal(payload, null);
  assert.equal(missing.length, 3);
  assert.match(missing[0], /Travis Perkins.*not linked to a QuickBooks vendor/);
  assert.match(missing[1], /Site 42.*not linked to a QuickBooks project/);
  assert.match(missing[2], /1 line has no Product\/Service or expense account/);
});

test("qbDocNumber truncates to QuickBooks' 21-character limit", () => {
  assert.equal(qbDocNumber("PO-1"), "PO-1");
  assert.equal(qbDocNumber("X".repeat(30)).length, 21);
});

// ===== Permissions =====
test("quickbooks.push is held by the finance side, not requesters", () => {
  for (const role of ["admin", "finance", "financial_controller"]) {
    assert.equal(isGrantedByDefault(role, "quickbooks.push"), true, role);
  }
  assert.equal(isGrantedByDefault("requester", "quickbooks.push"), false);
});

// ===== Carrying coding through item edits (items are deleted and re-inserted) =====
const coded = (description: string, unit: string, account: string | null) =>
  ({ description, unit, qbAccountId: account, qbClassId: null, qbTaxCodeId: null });

test("carryOverCoding matches lines by description and unit, in any order", () => {
  const out = carryOverCoding(
    [coded("Stone", "tonne", "10"), coded("Delivery", "each", "20")],
    [coded("Delivery", "each", null), coded("Stone", "tonne", null), coded("New item", "each", null)],
  );
  assert.deepEqual(out.map((i) => i.qbAccountId), ["20", "10", null]);
});

test("carryOverCoding never overwrites coding that was submitted, or claims one old line twice", () => {
  const out = carryOverCoding(
    [coded("Stone", "tonne", "10")],
    [coded("Stone", "tonne", "99"), coded("Stone", "tonne", null), coded("Stone", "tonne", null)],
  );
  assert.deepEqual(out.map((i) => i.qbAccountId), ["99", "10", null]);
});

test("carryOverCoding keeps coding by position when a description is edited and the line count is unchanged", () => {
  const out = carryOverCoding(
    [coded("Stone", "tonne", "10"), coded("Delivery", "each", "20")],
    [coded("Type 1 stone", "tonne", null), coded("Delivery", "each", null)],
  );
  assert.deepEqual(out.map((i) => i.qbAccountId), ["10", "20"]);
});

test("carryOverCoding does not guess by position when lines were added or removed", () => {
  const out = carryOverCoding(
    [coded("Stone", "tonne", "10")],
    [coded("Sand", "tonne", null), coded("Gravel", "tonne", null)],
  );
  assert.deepEqual(out.map((i) => i.qbAccountId), [null, null]);
});

// ===== Not duplicating a PO that already exists in QuickBooks =====
test("pickAdoptablePo only adopts a PO with the same number AND the same vendor", () => {
  const found = [{ Id: "5", VendorRef: { value: "50" } }, { Id: "6", VendorRef: { value: "77" } }];
  assert.equal(pickAdoptablePo(found, "77"), "6");
  assert.equal(pickAdoptablePo(found, "999"), null); // same number, different supplier: not ours
  assert.equal(pickAdoptablePo([], "50"), null);
  assert.equal(pickAdoptablePo([{ Id: "7" }], "50"), null);
});

// ===== Payload edge cases =====
test("buildQuickBooksPurchaseOrder omits ShipAddr entirely when there is no delivery address", () => {
  const input = baseInput();
  input.deliveryAddress = null;
  const p = buildQuickBooksPurchaseOrder(input).payload as any;
  assert.equal("ShipAddr" in p, false);
});

// ===== FC coding input =====
test("itemCodingSchema accepts ids or nulls and rejects blank ids and bad item ids", () => {
  const ok = [{ itemId: 3, qbAccountId: "70", qbClassId: null, qbTaxCodeId: "S" }];
  assert.equal(itemCodingSchema.safeParse(ok).success, true);
  assert.equal(itemCodingSchema.safeParse([{ ...ok[0], qbAccountId: "  " }]).success, false);
  assert.equal(itemCodingSchema.safeParse([{ ...ok[0], itemId: 0 }]).success, false);
});

const qbCustomers = [
  { id: "1", name: "Site 42 Extension", fullName: "Acme Ltd:Site 42 Extension", isProject: false },
  { id: "2", name: "Site 42", fullName: "Acme Ltd:Site 42", isProject: true },
  { id: "3", name: "Other Job", fullName: "Other Job", isProject: true },
];

test("suggestQbCustomers ranks an exact match above a partial one", () => {
  const out = suggestQbCustomers({ name: "Site 42" }, qbCustomers);
  assert.deepEqual(out.map((c) => c.id), ["2", "1"]);
});

test("suggestQbCustomers prefers the QB project ref and ranks real projects first", () => {
  const out = suggestQbCustomers({ name: "Whatever", qbprojref: "Acme Ltd:Site 42" }, qbCustomers);
  assert.equal(out[0].id, "2");
});

test("suggestQbCustomers returns nothing when there is no match", () => {
  assert.deepEqual(suggestQbCustomers({ name: "Zzz Tower" }, qbCustomers), []);
});

// ===== Requisition custom field =====
const prefsWith = (fields: Array<[string, string | boolean]>) => ({
  VendorAndPurchasesPrefs: {
    POCustomField: [{
      CustomField: fields.map(([Name, v]) =>
        typeof v === "boolean" ? { Name, Type: "BooleanType", BooleanValue: v } : { Name, Type: "StringType", StringValue: v }),
    }],
  },
});

test("findRequisitionCustomField returns the enabled requisition field's id", () => {
  const prefs = prefsWith([
    ["PurchasePrefs.UsePurchaseCustom1", false],
    ["PurchasePrefs.PurchaseCustomName1", "Site"],
    ["PurchasePrefs.UsePurchaseCustom2", true],
    ["PurchasePrefs.PurchaseCustomName2", "Requisition No."],
  ]);
  assert.equal(findRequisitionCustomField(prefs), "2");
  assert.equal(findRequisitionCustomField(prefsWith([
    ["PurchasePrefs.UsePurchaseCustom1", true],
    ["PurchasePrefs.PurchaseCustomName1", "Req #"],
  ])), "1");
});

test("findRequisitionCustomField ignores disabled, unrelated and malformed prefs", () => {
  assert.equal(findRequisitionCustomField(prefsWith([
    ["PurchasePrefs.UsePurchaseCustom1", false],
    ["PurchasePrefs.PurchaseCustomName1", "Requisition"],
  ])), null);
  assert.equal(findRequisitionCustomField(prefsWith([
    ["PurchasePrefs.UsePurchaseCustom1", true],
    ["PurchasePrefs.PurchaseCustomName1", "Site"],
  ])), null);
  assert.equal(findRequisitionCustomField(undefined), null);
  assert.equal(findRequisitionCustomField({ VendorAndPurchasesPrefs: { POCustomField: "x" } }), null);
});

test("buildQuickBooksPurchaseOrder adds the requisition custom field only when one is configured", () => {
  const withField = buildQuickBooksPurchaseOrder({ ...baseInput(), requisition: { number: "REQ-0001", customFieldId: "2" } });
  assert.deepEqual(withField.payload?.CustomField, [{ DefinitionId: "2", Type: "StringType", StringValue: "REQ-0001" }]);
  const without = buildQuickBooksPurchaseOrder({ ...baseInput(), requisition: { number: "REQ-0001", customFieldId: null } });
  assert.equal(without.payload && "CustomField" in without.payload, false);
});

test("buildQuickBooksPurchaseOrder holds back a line with no VAT code when the company has VAT", () => {
  const { payload, missing } = buildQuickBooksPurchaseOrder({ ...baseInput(), requireVat: true });
  assert.equal(payload, null);
  assert.deepEqual(missing, ["1 line has no VAT code"]);
});

test("editing a PO can't leave a line without a Product/Service or VAT code", async () => {
  const { editedLineProblems } = await import("../server/quickbooksCoding");
  const coded = { description: "Sand", unit: "bag", qbItemId: "1", qbAccountId: null, qbClassId: null, qbTaxCodeId: "2" };
  const lists = { items: new Set(["1"]), taxCodes: new Set(["2"]), classes: new Set<string>() };
  assert.deepEqual(editedLineProblems([coded], [{ description: "Sand", unit: "bag" }], lists), [], "coding carries over");
  assert.deepEqual(
    editedLineProblems([coded], [coded, { description: "Gravel", unit: "bag" }], lists),
    ["Line 2 has no Product/Service", "Line 2 has no VAT code"],
  );
});

test("an edit keeps what was set in QuickBooks and lets it recalculate the totals", async () => {
  const { mergeQuickBooksPurchaseOrder } = await import("../server/quickbooksPoBuilder");
  const existing = {
    Id: "9", SyncToken: "3", PrivateNote: "Typed in QuickBooks", TotalAmt: 10, TxnTaxDetail: {}, MetaData: {},
    APAccountRef: { value: "4" }, Line: [{ Id: "1" }], CustomField: [{ DefinitionId: "2", StringValue: "keep" }],
  };
  const merged = mergeQuickBooksPurchaseOrder(existing, {
    Line: [{ Amount: 20 }], PrivateNote: "REQ-1", CustomField: [{ DefinitionId: "1", StringValue: "REQ-1" }],
  }) as any;
  assert.deepEqual([merged.Id, merged.SyncToken, merged.PrivateNote, merged.APAccountRef.value], ["9", "3", "Typed in QuickBooks", "4"]);
  assert.deepEqual(merged.Line, [{ Amount: 20 }]);
  assert.deepEqual(merged.CustomField.map((f: any) => f.DefinitionId), ["2", "1"]);
  assert.equal("TotalAmt" in merged || "TxnTaxDetail" in merged || "MetaData" in merged, false);
  assert.equal((mergeQuickBooksPurchaseOrder(existing, { POStatus: "Closed" }) as any).TotalAmt, 10, "closing leaves the lines alone");
});
