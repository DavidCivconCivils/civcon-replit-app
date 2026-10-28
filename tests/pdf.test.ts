import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deliveryAddressLines,
  documentTotalPence,
  formatDocDate,
  formatGBP,
  formatQuantity,
  imageFormat,
  projectLabel,
  statusLabel,
  toPence,
} from "../server/pdfFormat";

// pdf.ts imports the company module, which needs a DB URL; with no company context no query is made.
process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:1/test";
process.env.DEV_DATABASE_URL ??= process.env.DATABASE_URL;

test("money is summed in pence and formatted as GBP", () => {
  assert.equal(toPence("0.10") + toPence("0.20"), 30);
  assert.equal(documentTotalPence([{ totalPrice: "0.10" }, { totalPrice: "0.20" }, { totalPrice: "1234.56" }], "9.99"), 123486);
  assert.equal(documentTotalPence([], "9.99"), 999);
  assert.equal(formatGBP("1234.5"), "£1,234.50");
  assert.equal(formatGBP(null), "£0.00");
  assert.equal(formatQuantity("2.000"), "2");
  assert.equal(formatQuantity("1.250"), "1.25");
});

test("status labels are human readable", () => {
  assert.equal(statusLabel("contracts_approved"), "Contracts Approved");
  assert.equal(statusLabel("financial_controller_approved"), "Financial Controller Approved");
  assert.equal(statusLabel("processed"), "Processed");
  assert.equal(statusLabel("cancelled"), "Cancelled");
  assert.equal(statusLabel("on_hold"), "On Hold");
});

test("project label, dates and delivery address", () => {
  assert.equal(projectLabel({ name: "Leeds Depot", contractNumber: null }), "Leeds Depot");
  assert.equal(projectLabel({ name: "Leeds Depot", contractNumber: "C-12" }), "Leeds Depot (C-12)");
  assert.equal(formatDocDate("2026-03-29"), "29 Mar 2026");
  assert.equal(formatDocDate(null), "—");
  assert.deepEqual(deliveryAddressLines("Unit 4, Ring Road, Leeds, LS1 2AB, Contact: Bob, 07700 900123"), ["Unit 4", "Ring Road", "Leeds", "LS1 2AB"]);
});

test("imageFormat detects PNG and JPEG", () => {
  assert.equal(imageFormat(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), "PNG");
  assert.equal(imageFormat(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "JPEG");
  assert.equal(imageFormat(Buffer.from("GIF89a")), null);
});

test("purchase order PDF renders long content over several pages", async () => {
  const { generatePDF } = await import("../server/pdf");
  const long = "Type 1 MOT sub-base aggregate, delivered in 20t loads, to be tipped at the north compound and spread to 150mm. ".repeat(3);
  const items = Array.from({ length: 30 }, (_, i) => ({
    description: i % 3 === 0 ? long : `Item ${i + 1}`,
    quantity: "2.000",
    unit: "tonne",
    unitPrice: "10.10",
    totalPrice: "20.20",
  }));
  const buffer = await generatePDF("purchaseOrder", {
    purchaseOrder: { poNumber: "PO-1", status: "issued", issueDate: "2026-10-28", totalAmount: "1.00", approvedByName: "Fiona Finance" },
    requisition: {
      requisitionNumber: "REQ-1", requestDate: "2026-10-20", deliveryDate: "2026-11-02", requestedById: "u1", requestedByName: "Rita Requester",
      deliveryAddress: "Site 1, Long Lane, Leeds, LS1 2AB", deliveryInstructions: `${long}\nCall ahead.`, status: "processed",
    },
    items,
    project: { name: "A very long project name that needs wrapping across lines", contractNumber: null, siteContactName: "Sam", siteContactPhone: "0113 000000" },
    supplier: { name: "Supplier Ltd", address: "1 Road\nTown\nCounty\nPostcode", email: "s@x.com", accountNumber: "ACC1" },
    approver: { firstName: "Fiona", lastName: "Finance", role: "finance" },
    user: { firstName: "Rita", lastName: "Requester" },
  } as any);
  const text = buffer.toString("latin1");
  assert.ok(text.startsWith("%PDF"));
  assert.ok((text.match(/\/Type \/Page\b/g) ?? []).length >= 2, "spans multiple pages");
});
