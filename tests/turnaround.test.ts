import test from "node:test";
import assert from "node:assert/strict";
import { summariseTurnaround, type TurnaroundRow } from "../shared/turnaround";

const row = (over: Partial<TurnaroundRow>): TurnaroundRow => ({
  companyName: "A", requester: { id: "1", name: "Sam" },
  contractsManager: null, financialController: null, poRaiser: null,
  leadDays: null, cmHours: null, fcHours: null, poHours: null, ...over,
});

test("median and average skip stages that haven't happened", () => {
  const { overall } = summariseTurnaround([row({ cmHours: 1 }), row({ cmHours: 2 }), row({ cmHours: 9 }), row({})]);
  assert.equal(overall.total, 4);
  assert.deepEqual(overall.stages.cmHours, { count: 3, avg: 4, median: 2 });
  assert.deepEqual(overall.stages.poHours, { count: 0, avg: null, median: null });
});

test("groups by company and lists the shortest notice first", () => {
  const summary = summariseTurnaround([
    row({ leadDays: 10 }),
    row({ companyName: "B", requester: { id: "2", name: "Alex" }, leadDays: 1 }),
    row({ companyName: "B", requester: { id: "2", name: "Alex" }, leadDays: 3 }),
    row({ requester: { id: "3", name: "Jo" } }),
  ]);
  assert.deepEqual(summary.companies.map((c) => [c.name, c.total]), [["A", 2], ["B", 2]]);
  // Jo has no delivery notice recorded, so isn't listed.
  assert.deepEqual(summary.team.leadDays.map((p) => [p.name, p.median]), [["Alex", 2], ["Sam", 10]]);
});

test("each step is credited to whoever did it, across companies, slowest first", () => {
  const adam = { id: "a", name: "Adam" };
  const matthew = { id: "m", name: "Matthew" };
  const luke = { id: "l", name: "Luke" };
  const { team } = summariseTurnaround([
    row({ contractsManager: adam, cmHours: 2, financialController: luke, fcHours: 1 }),
    row({ companyName: "B", contractsManager: adam, cmHours: 4 }),
    row({ contractsManager: matthew, cmHours: 8, financialController: luke, fcHours: 3 }),
  ]);
  assert.deepEqual(team.cmHours.map((p) => [p.name, p.median, p.count]), [["Matthew", 8, 1], ["Adam", 3, 2]]);
  assert.deepEqual(team.fcHours.map((p) => [p.name, p.median, p.count]), [["Luke", 2, 2]]);
  assert.deepEqual(team.poHours, []);
});

test("no requisitions", () => {
  const summary = summariseTurnaround([]);
  assert.equal(summary.overall.total, 0);
  assert.deepEqual(summary.companies, []);
});
