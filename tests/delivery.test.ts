import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryDisplay } from "../shared/delivery";

test("only delivered requisitions show an address", () => {
  assert.equal(deliveryDisplay("delivered").hasAddress, true);
  assert.equal(deliveryDisplay(undefined).hasAddress, true);
  assert.equal(deliveryDisplay("collected").hasAddress, false);
  assert.equal(deliveryDisplay("issue_po").hasAddress, false);
  assert.equal(deliveryDisplay("issue_po").sectionTitle, "Issue of PO");
});
