import { test } from "node:test";
import assert from "node:assert/strict";
import { buildExpiredCardsEmail, type ExpiredCard } from "../server/trainingExpiryEmail";

const card = (overrides: Partial<ExpiredCard>): ExpiredCard => ({
  employeeId: 1,
  employeeName: "Dale Brogan",
  jobRole: "Groundworker",
  phone: "07700 900000",
  certificationName: "CPCS - A58A - Excavator 360",
  cardNumber: "CPCS123",
  expiryDate: "2026-05-01",
  ...overrides,
});

test("returns nothing when there are no expired cards", () => {
  assert.equal(buildExpiredCardsEmail([], "2026-10-12"), null);
});

test("groups cards by operative and lists who must re-upload or leave site", () => {
  const email = buildExpiredCardsEmail(
    [
      card({}),
      card({ certificationName: "CPCS - A31 Ride-on Roller", cardNumber: null, expiryDate: "2026-04-18" }),
      card({ employeeId: 2, employeeName: "Adrian Duffy", jobRole: null, phone: null, expiryDate: "2026-02-28" }),
    ],
    "2026-10-12",
  )!;
  assert.equal(email.operativeCount, 2);
  assert.equal(email.cardCount, 3);
  assert.equal(email.subject, "Expired cards: 2 operatives must re-upload or leave site (12/10/2026)");
  assert.match(email.html, /leave site, in line with HS&amp;E requirements/);
  assert.ok(email.html.indexOf("Adrian Duffy") < email.html.indexOf("Dale Brogan"));
  assert.match(email.text, /A31 Ride-on Roller — expired 18\/04\/2026, 177 days overdue/);
  assert.match(email.text, /A58A - Excavator 360 \(No\. CPCS123\) — expired 01\/05\/2026, 164 days overdue/);
});

test("escapes HTML in names and card details", () => {
  const email = buildExpiredCardsEmail([card({ employeeName: "<b>Eve</b>", cardNumber: "A&B" })], "2026-10-12")!;
  assert.ok(!email.html.includes("<b>Eve</b>"));
  assert.match(email.html, /&lt;b&gt;Eve&lt;\/b&gt;/);
  assert.match(email.html, /A&amp;B/);
});

test("footer names the company, not a hardcoded one", () => {
  const email = buildExpiredCardsEmail([card({})], "2026-10-12", "Acme <Groundworks>")!;
  assert.match(email.html, /automated daily alert from the Acme &lt;Groundworks&gt; Training Matrix/);
  assert.ok(!email.html.includes("Civcon"));
  assert.match(buildExpiredCardsEmail([card({})], "2026-10-12")!.html, /alert from the Training Matrix/);
});
