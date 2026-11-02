import { test } from "node:test";
import assert from "node:assert/strict";

// trackingService imports the DB module, which needs a URL; no connection is made by these tests.
process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:1/test";
process.env.DEV_DATABASE_URL ??= process.env.DATABASE_URL;

test("opens on emails with CC/BCC are attributed to any recipient", async () => {
  const { openRecipientLabel } = await import("../server/trackingService");
  assert.equal(openRecipientLabel({ to: "supplier@x.com", cc: null, bcc: null }), "supplier@x.com");
  assert.equal(openRecipientLabel({ to: "supplier@x.com", cc: "buyer@y.com" }), "Any recipient (to: supplier@x.com)");
  assert.ok(openRecipientLabel({ to: "a".repeat(300), bcc: "b@y.com" }).length <= 255);
});

test("tracking list limit is capped at 500", async () => {
  const { clampTrackingLimit } = await import("../server/trackingService");
  assert.deepEqual([undefined, "abc", 0, 20, 10_000].map(clampTrackingLimit), [50, 50, 50, 20, 500]);
});
