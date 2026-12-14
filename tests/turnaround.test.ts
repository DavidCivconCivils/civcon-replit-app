import test from "node:test";
import assert from "node:assert/strict";
import { summariseTurnaround, type TurnaroundRow } from "../shared/turnaround";

const row = (over: Partial<TurnaroundRow>): TurnaroundRow => ({
  companyName: "A", requesterId: "1", requesterName: "Sam",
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
    row({ companyName: "B", requesterId: "2", requesterName: "Alex", leadDays: 1 }),
    row({ companyName: "B", requesterId: "2", requesterName: "Alex", leadDays: 3 }),
    row({ requesterId: "3", requesterName: "Jo" }),
  ]);
  assert.deepEqual(summary.companies.map((c) => [c.name, c.total]), [["A", 2], ["B", 2]]);
  assert.deepEqual(summary.requesters.map((r) => r.name), ["Alex", "Sam", "Jo"]);
  assert.equal(summary.requesters[0].stages.leadDays.median, 2);
});

test("no requisitions", () => {
  const summary = summariseTurnaround([]);
  assert.equal(summary.overall.total, 0);
  assert.deepEqual(summary.companies, []);
});
