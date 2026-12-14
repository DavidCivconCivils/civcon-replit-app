import { test } from "node:test";
import assert from "node:assert/strict";
import { ageLevel, daysWaiting, summarise, waitingLabel, type OutstandingItem } from "../shared/outstanding";
import { buildDigestEmail, buildWeeklySummaryEmail } from "../server/outstandingEmails";

process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:1/test";
process.env.DEV_DATABASE_URL ??= process.env.DATABASE_URL;

const NOW = Date.parse("2026-11-04T09:00:00Z");
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
const item = (over: Partial<OutstandingItem>): OutstandingItem => ({
  kind: "requisition", id: 1, companyId: 1, stage: "contracts", number: "REQ-1",
  projectName: "Leeds", requestedByName: "Rita", totalAmount: "120.50", deliveryDate: null, since: daysAgo(0), ...over,
});

test("ages turn amber at 2 days and red at 5", () => {
  assert.equal(daysWaiting(daysAgo(1.9), NOW), 1);
  assert.equal(ageLevel(1), "ok");
  assert.equal(ageLevel(2), "amber");
  assert.equal(ageLevel(5), "red");
  assert.equal(waitingLabel(0), "today");
  assert.equal(waitingLabel(1), "1 day");
  assert.equal(waitingLabel(6), "6 days");
});

test("summaries count per company and stage, keep the oldest, and list empty companies", () => {
  const companies = [{ id: 1, name: "Civcon", code: "CCE" }, { id: 2, name: "HTS", code: "HTS" }, { id: 3, name: "Procon", code: "PRC" }];
  const items = [
    item({ id: 1, companyId: 1, since: daysAgo(1) }),
    item({ id: 2, companyId: 1, since: daysAgo(6) }),
    item({ id: 3, companyId: 2, stage: "raise_po", since: daysAgo(3) }),
    item({ id: 4, companyId: 2, stage: "fc", since: daysAgo(9) }), // not one of this user's stages
  ];
  const s = summarise(companies, ["contracts", "raise_po"], items);
  const byCode = Object.fromEntries(s.companies.map((c) => [c.code, c]));
  assert.equal(byCode.CCE.total, 2);
  assert.equal(byCode.CCE.stages.contracts?.count, 2);
  assert.equal(byCode.CCE.oldestSince, daysAgo(6));
  assert.equal(byCode.HTS.total, 1, "FC items aren't counted for someone who can't approve them");
  assert.equal(byCode.PRC.total, 0);
});

test("the digest lists each company's items, flags overdue ones and is skipped when empty", () => {
  const companies = [{ companyId: 1, name: "Civcon" }, { companyId: 2, name: "HTS <&>" }];
  assert.equal(buildDigestEmail({ firstName: "Ada", companies, items: [], appUrl: "https://app", now: NOW }), null);
  const email = buildDigestEmail({
    firstName: "Ada", companies, appUrl: "https://app", now: NOW,
    items: [item({ companyId: 2, number: "REQ-9", since: daysAgo(7) }), item({ companyId: 1, number: "REQ-2" })],
  })!;
  assert.equal(email.subject, "2 items waiting for you (1 overdue)");
  assert.match(email.html, /HTS &lt;&amp;&gt;/, "company names are escaped");
  assert.match(email.html, /REQ-9[\s\S]*7 days/);
  assert.match(email.html, /across 2 companies/);
  assert.match(email.html, /https:\/\/app\/my-work/);
  assert.match(email.text, /REQ-2: Awaiting contracts approval, waiting today/);
});

test("the weekly summary covers every company, including ones that are up to date", () => {
  const email = buildWeeklySummaryEmail([
    { name: "Civcon", items: [item({ number: "REQ-5", since: daysAgo(8) })] },
    { name: "Procon", items: [] },
  ], "https://app", NOW);
  assert.equal(email.subject, "Weekly outstanding summary: 1 waiting, 1 overdue");
  assert.match(email.html, /Procon[\s\S]*Up to date/);
  assert.match(email.html, /REQ-5/);
});

test("morning jobs run on weekdays from 07:30 UK time, in winter and summer", async () => {
  const { jobsDue, londonNow } = await import("../server/outstandingJobs");
  assert.equal(jobsDue(new Date("2026-11-04T07:29:00Z")), false, "Wed 07:29 GMT");
  assert.equal(jobsDue(new Date("2026-11-04T07:30:00Z")), true, "Wed 07:30 GMT");
  assert.equal(jobsDue(new Date("2026-07-01T06:30:00Z")), true, "Wed 07:30 BST");
  assert.equal(jobsDue(new Date("2026-07-01T06:29:00Z")), false, "Wed 07:29 BST");
  assert.equal(jobsDue(new Date("2026-11-07T10:00:00Z")), false, "Saturday");
  assert.equal(jobsDue(new Date("2027-01-06T07:45:00Z")), true, "the 07:45 UTC cron in January");
  assert.equal(jobsDue(new Date("2026-07-01T07:45:00Z")), true, "the 07:45 UTC cron in July");
  assert.equal(londonNow(new Date("2026-11-02T23:30:00Z")).date, "2026-11-02");
  assert.equal(londonNow(new Date("2026-07-01T23:30:00Z")).date, "2026-07-02", "BST rolls the date over at 23:00 UTC");
});
