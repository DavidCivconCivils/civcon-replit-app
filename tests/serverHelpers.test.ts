import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml } from "../server/htmlEscape";
import { getAppBaseUrl, getTrackingBaseUrl } from "../server/appUrl";

test("escapeHtml escapes markup characters and tolerates null", () => {
  assert.equal(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;");
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(12.5), "12.5");
});

test("getAppBaseUrl prefers APP_URL, then REPLIT_DOMAINS, then the legacy URL in production", () => {
  assert.equal(getAppBaseUrl({ APP_URL: "https://office.example.com/", REPLIT_DOMAINS: "a.replit.app" }), "https://office.example.com");
  assert.equal(getAppBaseUrl({ REPLIT_DOMAINS: "one.replit.app,two.replit.app" }), "https://one.replit.app");
  assert.equal(getAppBaseUrl({ NODE_ENV: "production" }), "https://civcon-office.replit.app");
  assert.equal(getAppBaseUrl({}), "http://localhost:5000");
  assert.equal(getTrackingBaseUrl({ TRACKING_BASE_URL: "track.example.com", APP_URL: "https://x.example.com" }), "https://track.example.com");
  assert.equal(getTrackingBaseUrl({ APP_URL: "https://x.example.com" }), "https://x.example.com");
});
