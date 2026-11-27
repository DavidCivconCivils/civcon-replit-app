import { test } from "node:test";
import assert from "node:assert/strict";
import { qbAttention, type QbFlagInput } from "../shared/quickbooksFlag";

const issued: QbFlagInput = { status: "issued", qbSyncStatus: "not_sent", issuedAt: "2026-11-20T10:00:00Z" };

test("flags issued POs that haven't reached QuickBooks, by reason", () => {
  assert.equal(qbAttention(issued, true), "not_sent");
  assert.equal(qbAttention({ ...issued, qbSyncStatus: "failed", qbSyncError: "Bad vendor" }, true), "rejected");
  assert.equal(qbAttention({ ...issued, qbSyncStatus: "skipped" }, true), "not_sent");
  assert.equal(qbAttention({ ...issued, qbSyncStatus: "skipped", qbSyncError: "Subcontractor order" }, true), "manual_entry");
});

test("clears once the PO is in QuickBooks", () => {
  assert.equal(qbAttention({ ...issued, qbSyncStatus: "sent" }, true), null);
  assert.equal(qbAttention({ ...issued, qbSyncStatus: "manual" }, true), null);
  assert.equal(qbAttention({ ...issued, qbPoId: "145" }, true), null);
});

test("ignores unissued POs, older POs and companies without QuickBooks", () => {
  assert.equal(qbAttention({ ...issued, status: "pending" }, true), null);
  assert.equal(qbAttention({ ...issued, status: "cancelled" }, true), null);
  assert.equal(qbAttention({ ...issued, issuedAt: "2026-11-01T10:00:00Z" }, true), null);
  assert.equal(qbAttention({ ...issued, issuedAt: null, createdAt: "2026-11-20T10:00:00Z" }, true), "not_sent");
  assert.equal(qbAttention(issued, false), null);
});
