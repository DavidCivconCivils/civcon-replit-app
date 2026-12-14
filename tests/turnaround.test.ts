import test from "node:test";
import assert from "node:assert/strict";
import { rateStage, summariseTurnaround, type TurnaroundRow } from "../shared/turnaround";

const row = (over: Partial<TurnaroundRow>): TurnaroundRow => ({
  requester: { id: "1", name: "Sam" },
  contractsManager: null, financialController: null, poRaiser: null,
  leadDays: null, cmHours: null, fcHours: null, poHours: null, ...over,
});

test("each step is credited to whoever did it, slowest first, skipping steps not done", () => {
  const adam = { id: "a", name: "Adam" };
  const matthew = { id: "m", name: "Matthew" };
  const { total, team } = summariseTurnaround([
    row({ contractsManager: adam, cmHours: 1 }),
    row({ contractsManager: adam, cmHours: 2 }),
    row({ contractsManager: adam, cmHours: 9 }),
    row({ contractsManager: matthew, cmHours: 8 }),
    row({}),
  ]);
  assert.equal(total, 5);
  assert.deepEqual(
    team.cmHours.map((p) => [p.name, p.median, p.avg, p.count]),
    [["Matthew", 8, 8, 1], ["Adam", 2, 4, 3]],
  );
  assert.deepEqual(team.poHours, []);
});

test("ordering lists the shortest notice first", () => {
  const { team } = summariseTurnaround([
    row({ leadDays: 10 }),
    row({ requester: { id: "2", name: "Alex" }, leadDays: 1 }),
    row({ requester: { id: "2", name: "Alex" }, leadDays: 3 }),
  ]);
  assert.deepEqual(team.leadDays.map((p) => [p.name, p.median]), [["Alex", 2], ["Sam", 10]]);
});

test("ratings: more notice is better, less waiting is better", () => {
  assert.equal(rateStage("leadDays", 9).word, "Great planning");
  assert.equal(rateStage("leadDays", 2).word, "Cutting it fine");
  assert.equal(rateStage("leadDays", 1).word, "Last minute");
  assert.equal(rateStage("cmHours", 5).word, "Quick");
  assert.equal(rateStage("cmHours", 24).word, "OK");
  assert.equal(rateStage("poHours", 48).word, "Slow");
  assert.equal(rateStage("poHours", 500).fill, 8);
});
