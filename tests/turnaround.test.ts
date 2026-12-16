import test from "node:test";
import assert from "node:assert/strict";
import { formatWait, rateStage, requisitionTimeline, summariseTurnaround, type TurnaroundRow } from "../shared/turnaround";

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

test("one order's timeline times each step from the one before", () => {
  const steps = requisitionTimeline(
    {
      createdAt: "2026-12-01T09:00:00Z", requestedByName: "Sam",
      contractsApprovedAt: "2026-12-01T12:00:00Z", financialControllerApprovedAt: "2026-12-03T12:00:00Z",
    },
    { status: "issued", issuedAt: "2026-12-03T12:30:00Z", issuedByName: "Fran" },
  );
  assert.deepEqual(steps.map((s) => s.tookHours), [null, 3, 48, 0.5]);
  assert.deepEqual([steps[0].who, steps[3].who], ["Sam", "Fran"]);
});

test("the timeline leaves out waits that are unfinished or back-dated", () => {
  const steps = requisitionTimeline(
    { createdAt: "2026-12-02T09:00:00Z", contractsApprovedAt: "2026-12-01T09:00:00Z" },
    { status: "pending", createdAt: "2026-12-02T10:00:00Z" },
  );
  assert.deepEqual(steps.map((s) => s.tookHours), [null, null, null, null]);
  assert.equal(steps[3].at, null);
});

test("a skipped contracts step is shown as skipped, and the FC is timed from submission", () => {
  const at = "2026-12-01T09:00:00Z";
  const steps = requisitionTimeline(
    { createdAt: at, contractsApprovedAt: at, contractsApprovedByName: "Sam", financialControllerApprovedAt: "2026-12-01T11:00:00Z" },
    { status: "pending" },
  );
  assert.match(steps[1].label, /skipped/);
  assert.deepEqual([steps[1].tookHours, steps[2].tookHours], [null, 2]);
});

test("waits read in minutes, hours or days", () => {
  assert.deepEqual([0.5, 1, 30].map(formatWait), ["30 minutes", "1 hour", "1.3 days"]);
});
