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

test("a device clock behind the server does not re-trigger the forced update", () => {
  const forcedAt = Date.parse("2026-11-02T12:00:00Z");
  const behind = 3 * 60_000; // device is 3 minutes behind the server
  const now = forcedAt + 10 * 60_000 - behind; // device time, 10 min after the force
  const serverTime = new Date(forcedAt + 10 * 60_000).toISOString();
  const version = { forceUpdate: { at: new Date(forcedAt).toISOString(), byName: "Ada" }, forceUpdateWarningSeconds: 60, serverTime };
  assert.equal(forcedReloadAt(now - 5 * 60_000, version, now), null, "tab loaded 5 min ago, after the force");
  const loadedBefore = forcedAt - behind - 60_000; // genuinely opened before the force
  const nowSoon = forcedAt + 5_000 - behind;
  const v2 = { ...version, serverTime: new Date(forcedAt + 5_000).toISOString() };
  assert.equal(forcedReloadAt(loadedBefore, v2, nowSoon), nowSoon + 60_000, "older tab still gets the full warning");
});

test("a forced update already acted on is not shown again", () => {
  const forcedAt = Date.parse("2026-11-02T12:00:00Z");
  const at = new Date(forcedAt).toISOString();
  const version = { forceUpdate: { at, byName: "Ada" }, forceUpdateWarningSeconds: 60 };
  assert.equal(forcedReloadAt(forcedAt - 1000, version, forcedAt + 1000, at), null);
  assert.notEqual(forcedReloadAt(forcedAt - 1000, version, forcedAt + 1000, "older"), null);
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
