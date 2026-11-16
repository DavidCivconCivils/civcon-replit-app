import test from "node:test";
import assert from "node:assert/strict";
import { nextPoNumber } from "../server/poNumberSequence";

test("continues from the last created number (first in the newest-first list)", () => {
  assert.equal(nextPoNumber(["CCE90123", "CCE90100"]), "CCE90124");
  assert.equal(nextPoNumber(["CCE90100", "CCE90123"]), "CCE90101");
});

test("skips free text with no trailing number to find the last numbered PO", () => {
  assert.equal(nextPoNumber(["Urgent PO", "", "CCE90123", "CCE90100"]), "CCE90124");
});

test("keeps zero padding and grows the width on overflow", () => {
  assert.equal(nextPoNumber(["CCE00009"]), "CCE00010");
  assert.equal(nextPoNumber(["CCE99999"]), "CCE100000");
});

test("works for other companies' formats", () => {
  assert.equal(nextPoNumber(["ABC0042"]), "ABC0043");
  assert.equal(nextPoNumber(["PO-0042"]), "PO-0043");
  assert.equal(nextPoNumber(["XYZ-2026-00099"]), "XYZ-2026-00100");
  assert.equal(nextPoNumber(["1005", "1004"]), "1006");
});

test("handles very long digit runs without losing precision", () => {
  assert.equal(nextPoNumber(["A99999999999999999999"]), "A100000000000000000000");
});

test("returns null when there is nothing to continue from", () => {
  assert.equal(nextPoNumber([]), null);
  assert.equal(nextPoNumber(["", "hello"]), null);
});
