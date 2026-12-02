import { test } from "node:test";
import assert from "node:assert/strict";
import { applySuggestion, withoutSuggestedMarks } from "../client/src/lib/qbLineCoding";
import { classFromContractNumber, descriptionsMatch, suggestLines, type HistoryLine } from "../server/quickbooksSuggest";

const classes = [
  { id: "c3", name: "3000 Highways" },
  { id: "c4", name: "Contracts:4000 Civils" },
  { id: "c6", name: "6001 HTS" },
];
const h = (over: Partial<HistoryLine>): HistoryLine => ({
  description: "", supplierId: 1, projectId: 10, itemId: null, accountId: null, classId: null, taxCodeId: null, ...over,
});

test("descriptions match ignoring case/punctuation, and on strong word overlap", () => {
  assert.equal(descriptionsMatch("20mm MOT Type 1", "20MM mot, type 1"), true);
  assert.equal(descriptionsMatch("20mm MOT type 1 - 10t", "20mm MOT Type 1"), true);
  assert.equal(descriptionsMatch("20mm MOT Type 1", "Plant hire excavator"), false);
  assert.equal(descriptionsMatch("", "anything"), false);
});

test("class follows the contract-number prefix", () => {
  assert.equal(classFromContractNumber("3045", classes), "c3");
  assert.equal(classFromContractNumber("4120", classes), "c4");
  assert.equal(classFromContractNumber("9001", classes), null);
  assert.equal(classFromContractNumber("ABC", classes), null);
});

const base = { qbLines: [], supplierId: 1, project: { id: 10, contractNumber: "3045" }, classes };

test("same supplier + wording beats the supplier's latest coding", () => {
  const history = [
    h({ description: "Plant hire", itemId: "99", taxCodeId: "T2" }),
    h({ description: "20mm MOT Type 1", itemId: "7", taxCodeId: "T1" }),
  ];
  const [s] = suggestLines({ ...base, history, lines: [{ key: "a", description: "20mm mot type 1" }] });
  assert.equal(s.itemId, "7");
  assert.equal(s.taxCodeId, "T1");
});

test("another supplier's matching line beats the supplier's unrelated latest", () => {
  const history = [
    h({ description: "Plant hire", itemId: "99" }),
    h({ description: "Skip hire 8yd", supplierId: 2, accountId: "A5", taxCodeId: "T1" }),
  ];
  const [s] = suggestLines({ ...base, history, lines: [{ key: "a", description: "Skip hire 8yd" }] });
  assert.equal(s.accountId, "A5");
  assert.equal(s.itemId, null);
});

test("falls back to the supplier's latest coding, then QuickBooks history", () => {
  const history = [h({ description: "Plant hire", itemId: "99", taxCodeId: "T2" })];
  const [s] = suggestLines({ ...base, history, lines: [{ key: "a", description: "Something new" }] });
  assert.equal(s.itemId, "99");
  const [q] = suggestLines({ ...base, history: [], qbLines: [{ accountId: "Q1", taxCodeId: "QT" }], lines: [{ key: "a", description: "x" }] });
  assert.deepEqual([q.accountId, q.taxCodeId], ["Q1", "QT"]);
});

test("class: project history first, then prefix, else blank", () => {
  const history = [h({ description: "x", itemId: "1", classId: "c6", projectId: 10 })];
  assert.equal(suggestLines({ ...base, history, lines: [{ key: "a", description: "y" }] })[0].classId, "c6");
  assert.equal(suggestLines({ ...base, history: [], lines: [{ key: "a", description: "y" }] })[0].classId, "c3");
  assert.equal(suggestLines({ ...base, history: [], project: { id: 10, contractNumber: "9000" }, lines: [{ key: "a", description: "y" }] })[0].classId, null);
});

const sug = { itemId: "7", accountId: null, classId: "c3", taxCodeId: "T1" };

test("a suggestion fills blank fields only and never overwrites saved coding", () => {
  const blank = applySuggestion({}, sug);
  assert.deepEqual(blank.patch, { qbType: "product", qbItemId: "7", qbAccountId: null, qbClassId: "c3", qbTaxCodeId: "T1" });
  assert.deepEqual(blank.fields, { code: true, class: true, vat: true });

  const coded = applySuggestion({ qbAccountId: "A1", qbClassId: "c9" }, sug);
  assert.deepEqual(coded.patch, { qbTaxCodeId: "T1" });
  assert.deepEqual(coded.fields, { vat: true });
});

test("a line switched to Category only takes a Category suggestion", () => {
  assert.deepEqual(applySuggestion({ qbType: "category" }, { ...sug, classId: null, taxCodeId: null }).patch, {});
  assert.equal(applySuggestion({ qbType: "category" }, { ...sug, itemId: null, accountId: "A5" }).patch.qbAccountId, "A5");
});

test("editing a field removes only its Suggested mark", () => {
  const marks = { code: true, class: true, vat: true };
  assert.deepEqual(withoutSuggestedMarks(marks, { qbClassId: "c1" }), { code: true, vat: true });
  assert.deepEqual(withoutSuggestedMarks(marks, { qbType: "category", qbAccountId: null }), { class: true, vat: true });
});
