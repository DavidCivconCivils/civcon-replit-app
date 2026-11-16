import test from "node:test";
import assert from "node:assert/strict";
import { nextPoNumber } from "../server/poNumberSequence";

test("continues from the last created number (first in the newest-first list)", () => {
  assert.equal(nextPoNumber(["CCE90123", "CCE90100"]), "CCE90124");
  assert.equal(nextPoNumber(["CCE90100", "CCE90123"]), "CCE90101");
});

test("skips QuickBooks auto numbers and free text to find the last sequenced PO", () => {
  assert.equal(nextPoNumber(["1006", "Urgent PO", "CCE90123", "1005", "CCE-PO-2025-00001"]), "CCE90124");
});

test("keeps zero padding and grows the width on overflow", () => {
  assert.equal(nextPoNumber(["CCE00009"]), "CCE00010");
  assert.equal(nextPoNumber(["CCE99999"]), "CCE100000");
});

test("uses the prefix of the last created PO (per-company sequences)", () => {
  assert.equal(nextPoNumber(["ABC0042", "CCE90123"]), "ABC0043");
  assert.equal(nextPoNumber(["CCE90123", "ABC0042"]), "CCE90124");
});

test("returns null when there is nothing to continue from", () => {
  assert.equal(nextPoNumber([]), null);
  assert.equal(nextPoNumber(["1005", "", "hello"]), null);
});
