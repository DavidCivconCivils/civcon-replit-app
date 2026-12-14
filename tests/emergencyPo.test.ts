import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_EMERGENCY_LIMIT,
  EMERGENCY_PO_MAX_VALUE,
  canSeeEmergencyPo,
  emergencyOrderContact,
  emergencyPoRequestSchema,
  formatEmergencyLimit,
  visibleEmergencyPos,
  weeklyLimitFor,
} from "../shared/emergencyPo";
import { isGrantedByDefault } from "../shared/permissions";
import { users } from "../shared/schema";

const request = {
  projectId: 1,
  supplierId: 2,
  plantAsset: "13T excavator",
  breakdownDescription: "Hydraulic hose burst",
  confirmationChecked: true,
};

test("the weekly emergency PO allowance defaults to 10 unless set on the account", () => {
  assert.equal(DEFAULT_EMERGENCY_LIMIT, 10);
  assert.equal(users.emergencyLimit.default, DEFAULT_EMERGENCY_LIMIT);
  assert.equal(weeklyLimitFor({ role: "requester" }), 10);
  assert.equal(weeklyLimitFor(undefined), 10);
  assert.equal(weeklyLimitFor({ role: "requester", emergencyLimit: 3 }), 3);
  assert.equal(weeklyLimitFor({ role: "requester", emergencyLimit: 0 }), 0);
});

test("developers show as unlimited rather than a huge number", () => {
  assert.equal(formatEmergencyLimit(weeklyLimitFor({ role: "developer", emergencyLimit: 2 })), "Unlimited");
  assert.equal(formatEmergencyLimit(10), "10");
});

test("an emergency PO is capped at £25,000", () => {
  assert.equal(EMERGENCY_PO_MAX_VALUE, 25000);
  assert.equal(emergencyPoRequestSchema.safeParse({ ...request, estimatedCost: "25000.00" }).success, true);
  for (const estimatedCost of ["25000.01", "0", "-5", "12.345", "abc"]) {
    assert.equal(emergencyPoRequestSchema.safeParse({ ...request, estimatedCost }).success, false, estimatedCost);
  }
});

test("only emergency.view_all holders see other people's emergency POs", () => {
  const epos = [{ id: 1, createdById: "me" }, { id: 2, createdById: "them" }, { id: 3, createdById: null }];
  assert.deepEqual(visibleEmergencyPos(epos, "me", false).map(e => e.id), [1]);
  assert.deepEqual(visibleEmergencyPos(epos, "me", true).map(e => e.id), [1, 2, 3]);
  assert.equal(canSeeEmergencyPo(epos[1], "me", false), false);
  assert.equal(canSeeEmergencyPo(epos[1], "me", true), true);
});

test("every finance role that is notified of an emergency PO can see it", () => {
  for (const role of ["admin", "finance", "financial_controller"]) {
    assert.equal(isGrantedByDefault(role, "emergency.view_all"), true, role);
  }
  assert.equal(isGrantedByDefault("requester", "emergency.view_all"), false);
});

test("the order goes to the depot's email when it has one, otherwise the supplier's", () => {
  const supplier = { email: "sales@supplier.test", phone: "0100", name: "Supplier" };
  assert.equal(emergencyOrderContact(supplier, { name: "Leeds", email: "leeds@supplier.test" }).email, "leeds@supplier.test");
  assert.deepEqual(emergencyOrderContact(supplier, { name: "Leeds", email: "" }), { email: "sales@supplier.test", phone: "0100", depotName: "Leeds" });
  assert.equal(emergencyOrderContact({ email: null }).email, null);
});
