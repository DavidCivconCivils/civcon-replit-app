import { test } from "node:test";
import assert from "node:assert/strict";
import { itemsFingerprint } from "../shared/requisitionFingerprint";

const a = { description: "Cement", quantity: "10", unitPrice: "5.50" };
const b = { description: "Sand", quantity: 2, unitPrice: 12 };

test("same items in a different order match", () => {
  assert.equal(itemsFingerprint([a, b]), itemsFingerprint([b, a]));
});

test("numeric strings and numbers match", () => {
  assert.equal(itemsFingerprint([{ ...a, quantity: 10, unitPrice: 5.5 }]), itemsFingerprint([a]));
});

test("a changed quantity, price or description does not match", () => {
  assert.notEqual(itemsFingerprint([a]), itemsFingerprint([{ ...a, quantity: "11" }]));
  assert.notEqual(itemsFingerprint([a]), itemsFingerprint([{ ...a, unitPrice: "5.60" }]));
  assert.notEqual(itemsFingerprint([a]), itemsFingerprint([{ ...a, description: "Gravel" }]));
});
