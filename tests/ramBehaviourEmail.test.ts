import { test } from "node:test";
import assert from "node:assert/strict";

// ramBehaviourEmail only imports a type from ramTracking, so no database is touched.
import { buildBehaviourEmail, flaggedRows } from "../server/ramBehaviourEmail";

const row = (over: Partial<Parameters<typeof flaggedRows>[0][number]> = {}) => ({
  registration: "AB12 CDE", driver: "Sam", overspeedEvents: 0, idleEvents: 0, idleMinutes: 0, miles: 10, ...over,
});

test("flaggedRows keeps vehicles with speeding or 30+ idle minutes", () => {
  const rows = [row({ registration: "A" }), row({ registration: "B", overspeedEvents: 1 }), row({ registration: "C", idleMinutes: 30 }), row({ registration: "D", idleMinutes: 29 })];
  assert.deepEqual(flaggedRows(rows).map((r) => r.registration), ["B", "C"]);
});

test("buildBehaviourEmail returns null when nothing is flagged", () => {
  assert.equal(buildBehaviourEmail([row()], "17/11/2026"), null);
});

test("buildBehaviourEmail lists flagged vehicles and escapes names", () => {
  const email = buildBehaviourEmail([row({ driver: "<b>Sam</b>", overspeedEvents: 2 }), row({ registration: "OK" })], "17/11/2026", "Civcon");
  assert.ok(email);
  assert.equal(email.vehicleCount, 1);
  assert.match(email.subject, /1 vehicle flagged on 17\/11\/2026 - Civcon/);
  assert.ok(email.html.includes("&lt;b&gt;Sam&lt;/b&gt;"));
  assert.ok(!email.html.includes("<b>Sam</b>"));
  assert.ok(!email.text.includes("OK"));
});
