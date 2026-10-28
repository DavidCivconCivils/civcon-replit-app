import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RETRY_BACKOFF_MINUTES,
  decodeAttachments,
  describeRecipients,
  fitColumn,
  nextAttempt,
  retryDelayMs,
  sanitizeRecipientList,
} from "../server/emailQueuePolicy";

test("retry backoff grows 1, 5, 15, 60 minutes and then stays at 60", () => {
  assert.deepEqual([...RETRY_BACKOFF_MINUTES], [1, 5, 15, 60]);
  assert.deepEqual([1, 2, 3, 4, 5, 9].map((n) => retryDelayMs(n) / 60_000), [1, 5, 15, 60, 60, 60]);
});

test("nextAttempt reschedules until maxRetries, then fails for good", () => {
  const now = new Date("2026-10-28T10:00:00Z");
  assert.deepEqual(nextAttempt(1, 3, now), { status: "pending", scheduledAt: new Date("2026-10-28T10:01:00Z") });
  assert.deepEqual(nextAttempt(2, 3, now), { status: "pending", scheduledAt: new Date("2026-10-28T10:05:00Z") });
  assert.deepEqual(nextAttempt(3, 3, now), { status: "failed", scheduledAt: null });
});

test("sanitizeRecipientList keeps valid addresses and reports the rest", () => {
  assert.deepEqual(sanitizeRecipientList(" a@x.com, bad, b@y.co.uk ,"), { valid: "a@x.com, b@y.co.uk", invalid: ["bad"] });
  assert.deepEqual(sanitizeRecipientList(undefined), { valid: "", invalid: [] });
});

test("log helpers count recipients and fit varchar columns", () => {
  assert.equal(describeRecipients("a@x.com, b@x.com", "c@x.com", null), "to=2 cc=1 bcc=0");
  assert.equal(fitColumn("abcdef", 4), "abc…");
  assert.equal(fitColumn("abc", 4), "abc");
  assert.equal(fitColumn(null, 4), undefined);
});

test("decodeAttachments restores base64 content and rejects garbage", () => {
  const stored = JSON.stringify([{ filename: "po.pdf", content: Buffer.from("PDF").toString("base64") }]);
  assert.equal(decodeAttachments(stored)[0].content.toString(), "PDF");
  assert.deepEqual(decodeAttachments(null), []);
  assert.throws(() => decodeAttachments("{not json"));
});
