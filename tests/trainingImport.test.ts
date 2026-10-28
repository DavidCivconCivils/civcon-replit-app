import { test } from "node:test";
import assert from "node:assert/strict";
import { certificationStatusFor, londonToday, mapHeaders, normalizeDate, parseCsv, rowsFromTable, splitEmployeeName, toCsv } from "../shared/trainingImport";
import { planTrainingImport, type ImportContext } from "../server/trainingImport";

const options = { createMissingEmployees: true, defaultJobRole: "Operative" };

const ctx: ImportContext = {
  today: "2026-10-12",
  employees: [{ id: 1, firstName: "Kevin", lastName: "Hopkinson" }],
  certificationTypes: [{ id: 10, scheme: "CPCS", category: "A12 - Excavator 180", variant: null }],
  certifications: [
    { id: 100, employeeId: 1, certificationTypeId: 10, certificateNumber: null, issueDate: "2023-01-01", expiryDate: "2028-01-01", notes: null },
  ],
};

const row = (rowNumber: number, overrides: Record<string, string>) => ({
  rowNumber,
  employeeName: "Kevin Hopkinson",
  jobRole: "",
  scheme: "CPCS",
  category: "A12 - Excavator 180",
  variant: "",
  cardNumber: "",
  issueDate: "",
  expiryDate: "2028-01-01",
  notes: "",
  ...overrides,
});

test("normalizeDate reads UK, ISO, month/year and Excel serial dates", () => {
  assert.equal(normalizeDate("2026-02-28"), "2026-02-28");
  assert.equal(normalizeDate("05/03/2027"), "2027-03-05");
  assert.equal(normalizeDate("5.3.27"), "2027-03-05");
  assert.equal(normalizeDate("06/2028"), "2028-06-30");
  assert.equal(normalizeDate("Feb 2028"), "2028-02-29");
  assert.equal(normalizeDate("31 May 2028"), "2028-05-31");
  assert.equal(normalizeDate(46812), "2028-02-29");
  assert.equal(normalizeDate("31/02/2028"), null);
  assert.equal(normalizeDate("soon"), null);
});

test("normalizeDate does not read a bare year as an Excel serial", () => {
  assert.equal(normalizeDate("2028"), null);
  assert.equal(normalizeDate(2028), null);
  assert.equal(rowsFromTable([["Name", "Category", "Expiry Date"], ["Joe Bloggs", "Card", 2028]]).rows[0].expiryDate, "2028");
});

test("toCsv quotes cells and neutralises spreadsheet formulas", () => {
  assert.equal(toCsv([["a", 'say "hi"', null, 5, -3]]), '"a","say ""hi""","","5","-3"');
  assert.equal(
    toCsv([["=HYPERLINK(\"x\")", "+1", "-2+3", "@SUM(A1)", "\tTab", "\rCR", "a=b"]]),
    '"\'=HYPERLINK(""x"")","\'+1","\'-2+3","\'@SUM(A1)","\'\tTab","\'\rCR","a=b"',
  );
});

test("certificationStatusFor matches the matrix rules", () => {
  assert.equal(certificationStatusFor("2026-10-11", "2026-10-12"), "Expired");
  assert.equal(certificationStatusFor("2026-10-12", "2026-10-12"), "Expiring Soon");
  assert.equal(certificationStatusFor("2026-11-11", "2026-10-12"), "Expiring Soon");
  assert.equal(certificationStatusFor("2026-11-12", "2026-10-12"), "Valid");
});

test("londonToday uses the UK calendar date", () => {
  assert.equal(londonToday(new Date("2026-07-01T23:30:00Z")), "2026-07-02"); // 00:30 BST
  assert.equal(londonToday(new Date("2026-12-01T23:30:00Z")), "2026-12-01"); // GMT
});

test("generic ID/number columns are not taken as the card number", () => {
  const { mapping } = mapHeaders(["ID", "Name", "Category", "Number", "Expiry Date"]);
  assert.equal(mapping.cardNumber, undefined);
  assert.equal(mapHeaders(["Name", "Card No", "Category", "Expiry"]).mapping.cardNumber, 1);
});

test("parseCsv handles quotes, commas and CRLF", () => {
  assert.deepEqual(parseCsv('﻿"A","B"\r\n"x, y","say ""hi"""\r\n'), [["A", "B"], ["x, y", 'say "hi"']]);
});

test("rowsFromTable maps the exported report headers and reports missing columns", () => {
  const { rows, missing } = rowsFromTable([
    ["Employee Name", "Scheme", "Category", "Card / ID Number", "Status", "Expiry Date"],
    ["Adrian Duffy", "NPORS", "C202TK - Excavator", "N12345", "Expired", "2026-02-28"],
  ]);
  assert.deepEqual(missing, []);
  assert.equal(rows[0].cardNumber, "N12345");
  assert.equal(rows[0].expiryDate, "2026-02-28");
  assert.equal(rows[0].rowNumber, 2);
  assert.deepEqual(rowsFromTable([["Name", "Scheme"]]).missing, ["Category", "Expiry Date"]);
});

test("splitEmployeeName handles 'Last, First'", () => {
  assert.deepEqual(splitEmployeeName("Hopkinson, Kevin"), { firstName: "Kevin", lastName: "Hopkinson" });
  assert.deepEqual(splitEmployeeName("Mary Ann  Smith"), { firstName: "Mary Ann", lastName: "Smith" });
});

test("adds a card number to an existing card with the same expiry", () => {
  const { summary, writes } = planTrainingImport([row(2, { cardNumber: "CPCS123", employeeName: "kevin  hopkinson" })], ctx, options);
  assert.equal(summary.updated, 1);
  assert.equal(writes[0].existingCertificationId, 100);
  assert.equal(writes[0].values.certificateNumber, "CPCS123");
  assert.equal(writes[0].values.issueDate, "2023-01-01");
});

test("skips unchanged rows and older cards, keeps the latest duplicate in the file", () => {
  const { summary, writes } = planTrainingImport(
    [
      row(2, {}),
      row(3, { scheme: "CSCS", category: "Blue CSCS Skilled Worker Card", expiryDate: "2027-01-01" }),
      row(4, { scheme: "cscs", category: "blue cscs skilled worker card", expiryDate: "2029-07-31" }),
    ],
    { ...ctx, certifications: [] },
    options,
  );
  const byRow = Object.fromEntries(summary.rows.map((r) => [r.rowNumber, r.action]));
  assert.deepEqual(byRow, { 2: "create", 3: "skip", 4: "create" });
  assert.equal(writes.find((w) => w.rowNumber === 4)?.values.expiryDate, "2029-07-31");
  assert.deepEqual(summary.newCertificationTypes, ["CSCS - Blue CSCS Skilled Worker Card"]);

  const older = planTrainingImport([row(2, { expiryDate: "2027-01-01" })], ctx, options);
  assert.equal(older.summary.rows[0].action, "skip");
  assert.equal(planTrainingImport([row(2, {})], ctx, options).summary.rows[0].message, "Already up to date");
});

test("creates new employees only when allowed, and flags bad rows", () => {
  const rows = [
    row(2, { employeeName: "Domonic Comerford", jobRole: "Labourer" }),
    row(3, { expiryDate: "31/13/2028" }),
    row(4, { employeeName: "Cher" }),
  ];
  const allowed = planTrainingImport(rows, ctx, options);
  assert.deepEqual(allowed.summary.newEmployees, ["Domonic Comerford"]);
  assert.deepEqual(allowed.summary.rows.map((r) => r.action), ["create", "error", "error"]);
  assert.deepEqual(allowed.writes[0].employee, { newKey: "domonic comerford", firstName: "Domonic", lastName: "Comerford", jobRole: "Labourer" });
  assert.match(allowed.writes[0].values.notes ?? "", /Issue date not supplied/);
  assert.equal(allowed.writes[0].values.status, "Valid");

  const blocked = planTrainingImport(rows.slice(0, 1), ctx, { ...options, createMissingEmployees: false });
  assert.equal(blocked.summary.errors, 1);
  assert.equal(blocked.writes.length, 0);
});

test("new cards that have already expired are not imported as Valid", () => {
  const { writes } = planTrainingImport([row(2, { scheme: "CSCS", category: "Green Card", expiryDate: "2026-01-31" })], ctx, options);
  assert.equal(writes[0].values.status, "Expired");
});

test("renewing a card updates its status unless it was revoked", () => {
  const renewed = planTrainingImport([row(2, { expiryDate: "2030-01-01" })], ctx, options);
  assert.equal(renewed.writes[0].values.status, "Valid");
  const revoked = planTrainingImport(
    [row(2, { expiryDate: "2030-01-01" })],
    { ...ctx, certifications: [{ ...ctx.certifications[0], status: "Revoked" }] },
    options,
  );
  assert.equal(revoked.writes[0].values.status, undefined);
});
