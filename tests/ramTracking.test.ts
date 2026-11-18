import { test } from "node:test";
import assert from "node:assert/strict";

// ramTracking imports storage (DB module), which needs a URL; no connection is made by these tests.
process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:1/test";
process.env.DEV_DATABASE_URL ??= process.env.DATABASE_URL;
Object.assign(process.env, { RAM_CLIENT_ID: "id", RAM_CLIENT_SECRET: "secret", RAM_USERNAME: "user", RAM_PASSWORD: "pass" });

const load = () => import("../server/ramTracking");

test("normaliseReg ignores case and spacing", async () => {
  const { normaliseReg } = await load();
  assert.equal(normaliseReg("ab12 cde"), "AB12CDE");
  assert.equal(normaliseReg(null), "");
});

test("odometerToMiles treats values as miles unless RAM_ODOMETER_UNIT is km", async () => {
  const { odometerToMiles } = await load();
  assert.equal(odometerToMiles(1000.4, undefined), 1000);
  assert.equal(odometerToMiles(1609.344, "km"), 1000);
  assert.equal(odometerToMiles(undefined), null);
});

test("splitJourneys splits on ignition off and long gaps, keeping distance, speed and overspeed counts", async () => {
  const { splitJourneys } = await load();
  const p = (t: string, odometer: number, extra: object = {}) => ({ event_date: `2026-11-17T${t}:00Z`, odometer, ...extra });
  const journeys = splitJourneys([
    p("08:00", 100, { event_name: "Ignition On", formattedAddress: "Depot" }),
    p("08:10", 105, { speedKph: 90, speedLimitKph: 70 }),
    p("08:20", 110, { event_name: "Ignition Off", formattedAddress: "Site A" }),
    p("08:25", 110, { event_name: "Ignition On" }), // starts a new journey after ignition off
    p("08:30", 110.01), // stationary blip: dropped
    p("12:00", 200, { event_name: "Ignition On" }), // > 15 min gap
    p("12:10", 230, { speedKph: 50, speedLimitKph: 60, formattedAddress: "Site B" }),
  ]);
  assert.equal(journeys.length, 2);
  assert.deepEqual(
    { miles: journeys[0].miles, minutes: journeys[0].durationMinutes, max: journeys[0].maxSpeedKph, over: journeys[0].overspeedPoints, from: journeys[0].start.address, to: journeys[0].end.address },
    { miles: 10, minutes: 20, max: 90, over: 1, from: "Depot", to: "Site A" },
  );
  assert.equal(journeys[1].miles, 30);
  assert.equal(journeys[1].overspeedPoints, 0);
});

test("splitJourneys falls back to GPS distance without an odometer", async () => {
  const { splitJourneys } = await load();
  const [j] = splitJourneys([
    { event_date: "2026-11-17T08:00:00Z", latitude: 53.8, longitude: -1.55 },
    { event_date: "2026-11-17T08:10:00Z", latitude: 53.9, longitude: -1.55 },
  ]);
  assert.ok(j.miles > 6 && j.miles < 8);
});

test("summariseBehaviour sorts worst first and attaches drivers", async () => {
  const { summariseBehaviour } = await load();
  const rows = summariseBehaviour(
    [
      { vehicleRegistration: "AB12 CDE", totalGreenData: { overspeedEvents: 1, idleEvents: 2, idleTime: 10.4, totalDistanceMiles: 50.26 } },
      { vehicleRegistration: "XY99 ZZZ", totalGreenData: { overspeedEvents: 4 } },
      {},
    ],
    new Map([["AB12CDE", "Sam"]]),
  );
  assert.deepEqual(rows.map((r) => r.registration), ["XY99 ZZZ", "AB12 CDE"]);
  assert.deepEqual(rows[1], { registration: "AB12 CDE", driver: "Sam", overspeedEvents: 1, idleEvents: 2, idleMinutes: 10, miles: 50.3 });
});

test("parseRange rejects invalid, reversed and over-long ranges", async () => {
  const { parseRange } = await load();
  assert.ok("error" in parseRange("nope", "2026-11-17"));
  assert.ok("error" in parseRange("2026-11-17", "2026-11-16"));
  assert.ok("error" in parseRange("2026-11-01", "2026-11-17"));
  assert.ok(!("error" in parseRange("2026-11-10", "2026-11-17")));
});

test("ramGet caches within the TTL, shares in-flight calls and serves stale data on 429", async () => {
  const { ramGet, clearRamCache } = await load();
  clearRamCache();
  const realFetch = globalThis.fetch;
  let apiCalls = 0;
  let apiStatus = 200;
  globalThis.fetch = (async (url: string) => {
    if (String(url).includes("/oauth/token")) return new Response(JSON.stringify({ access_token: "t", expires_in: 3600 }));
    apiCalls++;
    return apiStatus === 200 ? new Response(JSON.stringify({ n: apiCalls })) : new Response("slow down", { status: apiStatus });
  }) as typeof fetch;
  try {
    const [a, b] = await Promise.all([ramGet<{ n: number }>("/x", 60_000), ramGet<{ n: number }>("/x", 60_000)]);
    assert.deepEqual([a.n, b.n, apiCalls], [1, 1, 1]);
    assert.equal((await ramGet<{ n: number }>("/x", 60_000)).n, 1); // cached
    apiStatus = 429;
    assert.equal((await ramGet<{ n: number }>("/x", 0)).n, 1); // expired, but stale beats an error
    await assert.rejects(ramGet("/never-fetched", 0), /429/);
  } finally {
    globalThis.fetch = realFetch;
    clearRamCache();
  }
});
