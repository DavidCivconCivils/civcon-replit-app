import { test } from "node:test";
import assert from "node:assert/strict";
import { bulletText, commitsAfter, groupCommits, newBullets, ukDay } from "../server/changelogCommits";

const c = (hash: string, date: string, subject: string) => ({ hash, date, subject });

test("commits after the last synced one, or after a day when it is unknown", () => {
  const commits = [c("c", "2026-11-17T10:00:00Z", "fix: c"), c("b", "2026-11-16T10:00:00Z", "fix: b"), c("a", "2026-11-15T10:00:00Z", "fix: a")];
  assert.deepEqual(commitsAfter(commits, "b", null).map((x) => x.hash), ["c"]);
  assert.deepEqual(commitsAfter(commits, "c", null), []);
  assert.deepEqual(commitsAfter(commits, "gone", "2026-11-15", new Date("2026-11-17T12:00:00Z")).map((x) => x.hash), ["c", "b"]);
  assert.deepEqual(commitsAfter(commits, null, null, new Date("2026-11-17T12:00:00Z")).length, 3);
});

test("the UK day follows British Summer Time", () => {
  assert.equal(ukDay("2026-07-01T23:30:00Z"), "2026-07-02");
  assert.equal(ukDay("2026-12-01T23:30:00Z"), "2026-12-01");
});

test("commits group by UK day and type, with readable bullets", () => {
  const groups = groupCommits([
    c("4", "2026-07-01T23:30:00Z", "fix(quickbooks): refresh via token"),
    c("3", "2026-07-01T09:00:00Z", "fix(requisitions): stop double submits"),
    c("2", "2026-07-01T08:00:00Z", "feat: add thing"),
    c("1", "2026-07-01T07:00:00Z", "Tidy things up"),
  ]);
  assert.deepEqual(groups.map((g) => `${g.version}:${g.type}`), ["2026.07.02:bugfix", "2026.07.01:bugfix", "2026.07.01:feature", "2026.07.01:improvement"]);
  assert.deepEqual(groups[0].bullets, ["Quickbooks: refresh via token"]);
  assert.equal(bulletText("feat: add thing"), "Add thing");
  assert.equal(bulletText("Tidy things up"), "Tidy things up");
});

test("bullets already in an entry are not added again", () => {
  assert.deepEqual(newBullets("• A\n• B", ["B", "C"]), ["C"]);
  assert.deepEqual(newBullets("• A", ["A"]), []);
});
