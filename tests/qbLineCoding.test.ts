import { test } from "node:test";
import assert from "node:assert/strict";
import { attentionItems, codingPayload, initialSupplierChoice, purchaseTypeOf, supplierChoicePayload, switchPurchaseType } from "../client/src/lib/qbLineCoding";
import { codingForReplacement, effectiveQbVendorId, withoutCoding } from "../server/quickbooksCoding";

const line = { description: "Sub-base", unit: "t" };
const coded = { ...line, qbItemId: "1", qbAccountId: null, qbClassId: "2", qbTaxCodeId: "3" };
const cleared = { ...line, qbItemId: null, qbAccountId: null, qbClassId: null, qbTaxCodeId: null };

test("coding cleared on an edit screen stays cleared", () => {
  assert.deepEqual(codingForReplacement([coded], [cleared]), [cleared]);
});

test("a save without coding keys keeps the coding, including after keys are stripped", () => {
  assert.equal(codingForReplacement([coded], [{ ...line }])[0].qbClassId, "2");
  assert.equal(codingForReplacement([coded], [withoutCoding(cleared)])[0].qbItemId, "1");
});

test("an order's own QuickBooks vendor wins over the supplier's link", () => {
  assert.equal(effectiveQbVendorId("9", "4"), "9");
  assert.equal(effectiveQbVendorId(null, "4"), "4");
  assert.equal(effectiveQbVendorId(null, null), null);
});

test("purchase type follows the saved coding, and switching clears the other side", () => {
  assert.equal(purchaseTypeOf({ qbAccountId: "5" }), "category");
  assert.equal(purchaseTypeOf({ qbItemId: "1", qbAccountId: "5" }), "product");
  assert.equal(purchaseTypeOf({}), "product");
  assert.deepEqual(switchPurchaseType("category"), { qbType: "category", qbItemId: null });
  assert.deepEqual(codingPayload({ qbType: "category", qbAccountId: "5", qbClassId: "2" }),
    { qbItemId: null, qbAccountId: "5", qbClassId: "2", qbTaxCodeId: null });
  assert.equal(codingPayload({ qbItemId: "1", qbAccountId: "5" }).qbAccountId, null);
});

test("supplier choice: ticked links, unticked is this order only, removing clears it", () => {
  assert.deepEqual(initialSupplierChoice(null), { vendorId: null, linkSupplier: true });
  assert.deepEqual(supplierChoicePayload({ vendorId: "9", linkSupplier: true }, null, false), { vendorId: "9", linkSupplier: true });
  assert.deepEqual(supplierChoicePayload({ vendorId: "9", linkSupplier: false }, null, false), { vendorId: "9", linkSupplier: false });
  assert.equal(supplierChoicePayload(initialSupplierChoice("9"), "9", false), undefined);
  assert.equal(supplierChoicePayload({ vendorId: null, linkSupplier: false }, "9", false), null);
  assert.equal(supplierChoicePayload({ vendorId: null, linkSupplier: true }, null, false), undefined);
  assert.equal(supplierChoicePayload({ vendorId: "9", linkSupplier: true }, null, true), undefined);
  // linked later: keeping the one-off sends nothing, dropping it clears it
  assert.equal(supplierChoicePayload(initialSupplierChoice("9"), "9", true), undefined);
  assert.equal(supplierChoicePayload({ vendorId: null, linkSupplier: false }, "9", true), null);
});

test("the checklist separates what QuickBooks needs from what is recommended", () => {
  const items = attentionItems({
    supplierNeedsVendor: true, projectNeedsLink: false, hasClasses: false,
    lines: [{ key: "a", qbItemId: "1", qbTaxCodeId: "3" }, { key: "b", qbType: "category" }],
  });
  assert.deepEqual(items.map((i) => [i.label, i.required]), [
    ["Choose the QuickBooks supplier", true],
    ["Line 2 needs a Category", true],
    ["Line 2 has no VAT code", false],
  ]);
});
