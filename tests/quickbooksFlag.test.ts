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

test("ignores unissued POs and older POs", () => {
  assert.equal(qbAttention({ ...issued, status: "pending" }, true), null);
  assert.equal(qbAttention({ ...issued, status: "cancelled" }, true), null);
  assert.equal(qbAttention({ ...issued, issuedAt: "2026-11-01T10:00:00Z" }, true), null);
  assert.equal(qbAttention({ ...issued, issuedAt: null, createdAt: "2026-11-20T10:00:00Z" }, true), "not_sent");
  assert.equal(qbAttention(issued, false), "waiting_connection");
});

test("unsent POs wait while QuickBooks isn't connected, sent ones don't", () => {
  assert.equal(qbAttention({ ...issued, qbSyncStatus: "skipped" }, false), "waiting_connection");
  assert.equal(qbAttention({ ...issued, qbSyncStatus: "sent", qbPoId: "9" }, false), null);
  assert.equal(qbAttention({ ...issued, qbSyncStatus: "manual" }, false), null);
});

test("a check's warnings flag even a linked PO", () => {
  const linked = { ...issued, qbSyncStatus: "sent", qbPoId: "9" };
  assert.equal(qbAttention({ ...linked, qbReview: "mismatch" }, true), "mismatch");
  assert.equal(qbAttention({ ...linked, qbReview: "possible_duplicate" }, true), "possible_duplicate");
  assert.equal(qbAttention({ ...linked, qbReview: null }, true), null);
});

test("a QuickBooks rejection leads with the reason, not Intuit's boilerplate", async () => {
  const { readableQbError } = await import("../shared/quickbooksFlag");
  const generic = "A business validation error has occurred while processing your request";
  assert.equal(readableQbError(`6000: ${generic}: Business Validation Error: Select a VAT rate.`), "Select a VAT rate.");
  assert.equal(readableQbError(`6000: ${generic}`), `6000: ${generic}`);
});
