import { test } from "node:test";
import assert from "node:assert/strict";
import { forcedReloadAt, isNewBuildLive, isStaleCodeError, looksLikeAForm, FORCE_UPDATE_MAX_AGE_MS } from "../client/src/lib/appUpdate";

test("a new build is only reported when both builds are real and differ", () => {
  assert.equal(isNewBuildLive("abc-1", "abc-2"), true);
  assert.equal(isNewBuildLive("abc-1", "abc-1"), false);
  assert.equal(isNewBuildLive("dev", "abc-2"), false, "development");
  assert.equal(isNewBuildLive("abc-1", "dev"), false);
  assert.equal(isNewBuildLive("abc-1", "unknown"), false, "server lost its build info");
  assert.equal(isNewBuildLive("abc-1", null), false);
});

test("a forced update only reloads tabs opened before it, after the warning", () => {
  const forcedAt = Date.parse("2026-11-02T12:00:00Z");
  const version = { forceUpdate: { at: new Date(forcedAt).toISOString(), byName: "Ada" }, forceUpdateWarningSeconds: 60 };
  assert.equal(forcedReloadAt(forcedAt - 1000, version, forcedAt + 5000), forcedAt + 5000 + 60_000, "older tab heard 5s later: full warning from now");
  assert.equal(forcedReloadAt(forcedAt - 1000, version, forcedAt), forcedAt + 60_000);
  assert.equal(forcedReloadAt(forcedAt + 1000, version, forcedAt + 2000), null, "tab opened after it");
  assert.equal(forcedReloadAt(forcedAt - 1000, version, forcedAt + FORCE_UPDATE_MAX_AGE_MS + 1), null, "too old");
  assert.equal(forcedReloadAt(forcedAt - 1000, { forceUpdate: null }, forcedAt), null);
});

test("form pages and stale-code errors are recognised", () => {
  assert.equal(looksLikeAForm("/requisitions/new"), true);
  assert.equal(looksLikeAForm("/purchase-orders/12/edit"), true);
  assert.equal(looksLikeAForm("/emergency-breakdown"), true);
  assert.equal(looksLikeAForm("/requisitions"), false);
  assert.equal(looksLikeAForm("/"), false);
  assert.equal(isStaleCodeError("Failed to fetch dynamically imported module: https://x/assets/a-123.js"), true);
  assert.equal(isStaleCodeError("Importing a module script failed."), true);
  assert.equal(isStaleCodeError("Cannot read properties of undefined"), false);
});
