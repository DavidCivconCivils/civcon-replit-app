import { test } from "node:test";
import assert from "node:assert/strict";

// dvsaScheduler imports the DB module, which needs a URL; no connection is made by these tests.
process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:1/test";
process.env.DEV_DATABASE_URL ??= process.env.DATABASE_URL;
Object.assign(process.env, {
  DVSA_TOKEN_URL: "https://token.test/oauth",
  DVSA_CLIENT_ID: "id",
  DVSA_CLIENT_SECRET: "secret",
  DVSA_SCOPE_URL: "scope",
  DVSA_API_KEY: "key",
});

const load = () => import("../server/dvsaScheduler");

test("clampWindowDays keeps the refresh window between 1 and 90 days", async () => {
  const { clampWindowDays } = await load();
  assert.deepEqual([undefined, "abc", 0, 30.4, 500, "7"].map(clampWindowDays), [45, 45, 1, 30, 90, 7]);
});

test("dvsaRetryDelayMs backs off and honours Retry-After", async () => {
  const { dvsaRetryDelayMs } = await load();
  assert.equal(dvsaRetryDelayMs(1), 1000);
  assert.equal(dvsaRetryDelayMs(2), 3000);
  assert.equal(dvsaRetryDelayMs(1, "2"), 2000);
  assert.equal(dvsaRetryDelayMs(1, "120"), 10000);
});

test("latestMotExpiry uses the newest passed test and converts DD.MM.YYYY", async () => {
  const { latestMotExpiry, buildMotPayload } = await load();
  const tests = [
    { completedDate: "2025-03-01T10:00:00Z", testResult: "PASSED", expiryDate: "2026-03-01" },
    { completedDate: "2026-02-20T10:00:00Z", testResult: "FAILED", odometerValue: "51000" },
    { completedDate: "2026-02-25T10:00:00Z", testResult: "PASSED", expiryDate: "24.02.2027", odometerValue: "51010" },
  ];
  assert.equal(latestMotExpiry(tests), "2027-02-24");
  assert.equal(latestMotExpiry([]), null);
  const payload = buildMotPayload({ make: "FORD", motTests: tests }, { registration: "AB12CDE", model: "Transit" });
  assert.equal(payload.motExpiry, "2027-02-24");
  assert.equal(payload.latestMileage, 51010);
  assert.equal(payload.model, "Transit");
  assert.equal(payload.motTests[0].testResult, "PASSED");
});

test("fetchMotHistory retries 429, refreshes the token on 401 and maps 404", async () => {
  const { fetchMotHistory } = await load();
  const calls: string[] = [];
  let tokens = 0;
  const queue: Response[] = [
    new Response("", { status: 429, headers: { "retry-after": "0" } }),
    new Response("", { status: 401 }),
    new Response(JSON.stringify([{ registration: "AB12CDE", motTests: [] }]), { status: 200 }),
    new Response("", { status: 404 }),
  ];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    assert.ok(init.signal, "every request has a timeout signal");
    if (String(url).startsWith("https://token.test")) {
      tokens++;
      return new Response(JSON.stringify({ access_token: `t${tokens}`, expires_in: 3600 }), { status: 200 });
    }
    calls.push((init.headers as Record<string, string>).Authorization);
    return queue.shift()!;
  }) as typeof fetch;
  try {
    const ok = await fetchMotHistory("AB12CDE");
    assert.equal(ok.status, "ok");
    assert.deepEqual(calls, ["Bearer t1", "Bearer t1", "Bearer t2"]);
    assert.deepEqual(await fetchMotHistory("ZZ99ZZZ"), { status: "not_found" });
  } finally {
    globalThis.fetch = realFetch;
  }
});
