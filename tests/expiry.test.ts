import test from "node:test";
import assert from "node:assert/strict";
import { expiryStatus, londonToday, storedCertStatusFor, normaliseCertStatus, missingRequiredTypes } from "../shared/expiry";

const today = "2026-11-17";

test("expiryStatus boundaries", () => {
  assert.equal(expiryStatus("2026-11-16", { today }), "expired");
  assert.equal(expiryStatus("2026-11-17", { today }), "due_soon");
  assert.equal(expiryStatus("2026-12-17", { today }), "due_soon"); // +30
  assert.equal(expiryStatus("2026-12-18", { today }), "ok"); // +31
  assert.equal(expiryStatus(null, { today }), "none");
  assert.equal(expiryStatus("not a date", { today }), "none");
});

test("expiryStatus accepts ISO timestamps and a custom window", () => {
  assert.equal(expiryStatus("2026-11-16T23:00:00.000Z", { today }), "expired");
  assert.equal(expiryStatus("2027-01-17", { today, soonDays: 60 }), "ok"); // +61
  assert.equal(expiryStatus("2027-01-16", { today, soonDays: 60 }), "due_soon"); // +60
});

test("londonToday uses the UK calendar day around midnight in BST", () => {
  // 23:30 UTC on 30 June is already 1 July in London (BST).
  assert.equal(londonToday(new Date("2026-06-30T23:30:00Z")), "2026-07-01");
  assert.equal(londonToday(new Date("2026-12-30T23:30:00Z")), "2026-12-30");
});

test("storedCertStatusFor keeps manual statuses and follows the date otherwise", () => {
  assert.equal(storedCertStatusFor("2026-11-16", "Valid", today), "expired");
  assert.equal(storedCertStatusFor("2026-11-20", "valid", today), "expiring");
  assert.equal(storedCertStatusFor("2027-06-01", "Expired", today), "valid");
  assert.equal(storedCertStatusFor("2027-06-01", "Revoked", today), "revoked");
  assert.equal(storedCertStatusFor("2026-01-01", "suspended", today), "suspended");
  assert.equal(storedCertStatusFor("2026-01-01", "Pending", today), "pending");
});

test("normaliseCertStatus maps historic spellings", () => {
  assert.equal(normaliseCertStatus("Expiring Soon"), "expiring");
  assert.equal(normaliseCertStatus("Valid"), "valid");
  assert.equal(normaliseCertStatus(""), "");
  assert.equal(normaliseCertStatus("whatever"), "");
});

test("missingRequiredTypes only reports required types with no certificate", () => {
  const types = [
    { id: 1, isRequired: true },
    { id: 2, isRequired: true },
    { id: 3, isRequired: false },
  ];
  assert.deepEqual(missingRequiredTypes([{ certificationTypeId: 1 }], types).map((t) => t.id), [2]);
  assert.deepEqual(missingRequiredTypes([], types).map((t) => t.id), [1, 2]);
});
