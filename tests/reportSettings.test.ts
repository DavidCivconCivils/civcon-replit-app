import { test } from "node:test";
import assert from "node:assert/strict";

// reportSettings imports the DB module, which needs a URL; no connection is made by these tests.
process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:1/test";
process.env.DEV_DATABASE_URL ??= process.env.DATABASE_URL;

test("mergeReportConfig keeps valid stored values when the rest no longer parses", async () => {
  const { mergeReportConfig } = await import("../server/reportSettings");
  const defaults = { enabled: true, roles: ["admin" as const], extraEmails: [] };
  assert.deepEqual(
    mergeReportConfig({ enabled: false, roles: ["admin", "retired_role"], extraEmails: ["ops@x.com", "nope"] }, defaults),
    { enabled: false, roles: ["admin"], extraEmails: ["ops@x.com"] },
  );
  assert.equal(mergeReportConfig({ enabled: "false" }, defaults).enabled, false);
  assert.deepEqual(mergeReportConfig({ enabled: false }, defaults), { enabled: false, roles: ["admin"], extraEmails: [] });
  assert.deepEqual(mergeReportConfig("garbage", defaults), defaults);
});
