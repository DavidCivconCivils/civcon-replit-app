import test from "node:test";
import assert from "node:assert/strict";
import { nextPoNumber } from "../server/poNumberSequence";

test("continues from the highest number with the newest prefix", () => {
  assert.equal(nextPoNumber(["CCE90123", "CCE90100"]), "CCE90124");
  assert.equal(nextPoNumber(["CCE90100", "CCE90123"]), "CCE90124");
});

test("ignores QuickBooks auto numbers and free text", () => {
  assert.equal(nextPoNumber(["1006", "CCE90123", "1005", "Urgent PO", "CCE-PO-2025-00001"]), "CCE90124");
});

test("keeps zero padding and grows the width on overflow", () => {
  assert.equal(nextPoNumber(["CCE00009"]), "CCE00010");
  assert.equal(nextPoNumber(["CCE99999"]), "CCE100000");
});

test("takes the prefix from the newest entry (per-company sequences)", () => {
  assert.equal(nextPoNumber(["ABC0042", "CCE90123"]), "ABC0043");
  assert.equal(nextPoNumber(["CCE90123", "ABC0042"]), "CCE90124");
});

test("returns null when there is nothing to continue from", () => {
  assert.equal(nextPoNumber([]), null);
  assert.equal(nextPoNumber(["1005", "", "hello"]), null);
});

test("a higher portal number than QuickBooks wins when lists are merged", () => {
  const qb = ["CCE90120"];
  const portal = ["CCE90122", "CCE90121"];
  assert.equal(nextPoNumber([...qb, ...portal]), "CCE90123");
});
