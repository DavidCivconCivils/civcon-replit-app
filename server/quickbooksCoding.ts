// Pure helpers for the QuickBooks PO push: suggesting line coding from history,
// matching portal suppliers to QuickBooks vendors, and keeping coding through edits.
// No database or network access.
import { z } from "zod";
import { lineProblems, type QbActiveLists } from "../shared/qbReadiness";

export interface CodedLine {
  itemId?: string | null;
  accountId?: string | null;
  classId?: string | null;
  taxCodeId?: string | null;
}

export interface CodingSuggestion {
  itemId: string | null;
  accountId: string | null;
  classId: string | null;
  taxCodeId: string | null;
}

// Most frequent value; the first one seen wins a tie, so pass newest history first.
function mostCommon(values: (string | null | undefined)[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

// Per field, prefer what the portal itself recorded for this supplier; fall back to
// what QuickBooks history shows.
export function tallyCoding(portalLines: CodedLine[], qbLines: CodedLine[]): CodingSuggestion {
  const pick = (field: keyof CodedLine) =>
    mostCommon(portalLines.map((l) => l[field])) ?? mostCommon(qbLines.map((l) => l[field]));
  return { itemId: pick("itemId"), accountId: pick("accountId"), classId: pick("classId"), taxCodeId: pick("taxCodeId") };
}

// What the Financial Controller submits at approval: coding per requisition item.
const qbId = z.string().trim().min(1).max(50).nullable();
export const itemCodingSchema = z.array(z.object({
  itemId: z.number().int().positive(),
  qbItemId: qbId.optional().default(null),
  qbAccountId: qbId,
  qbClassId: qbId,
  qbTaxCodeId: qbId,
})).max(500);

// ===== Keeping coding through item edits =====
// Editing a requisition/PO deletes and re-inserts its items, so the new rows have to
// pick up the coding the old ones carried.
export interface ItemCodingFields {
  qbItemId?: string | null;
  qbAccountId?: string | null;
  qbClassId?: string | null;
  qbTaxCodeId?: string | null;
}
type CodableItem = { description: string; unit: string } & ItemCodingFields;

const hasCoding = (i: ItemCodingFields) => !!(i.qbItemId || i.qbAccountId || i.qbClassId || i.qbTaxCodeId);
const withCodingOf = <N extends ItemCodingFields>(next: N, from: ItemCodingFields): N => ({
  ...next,
  qbItemId: from.qbItemId ?? null,
  qbAccountId: from.qbAccountId ?? null,
  qbClassId: from.qbClassId ?? null,
  qbTaxCodeId: from.qbTaxCodeId ?? null,
});

// A line takes the coding of the old line with the same description and unit. If a
// description was edited and the number of lines is unchanged, it falls back to the same
// position. Never guesses by position when lines were added or removed, and never
// overwrites coding that was submitted with the new line.
export function carryOverCoding<N extends CodableItem>(previous: CodableItem[], next: N[]): N[] {
  const claimed = new Set<number>();
  const result = [...next];

  next.forEach((item, i) => {
    if (hasCoding(item)) return;
    const at = previous.findIndex((p, j) => !claimed.has(j) && hasCoding(p) && p.description === item.description && p.unit === item.unit);
    if (at >= 0) {
      claimed.add(at);
      result[i] = withCodingOf(item, previous[at]);
    }
  });

  if (previous.length === next.length) {
    next.forEach((item, i) => {
      if (hasCoding(result[i]) || claimed.has(i) || !hasCoding(previous[i])) return;
      claimed.add(i);
      result[i] = withCodingOf(item, previous[i]);
    });
  }
  return result;
}

// The edit screens send all four coding fields on every line. That is the whole truth,
// so coding cleared there stays cleared. Any other save keeps the coding the lines had.
export function codingForReplacement<N extends CodableItem>(previous: CodableItem[], next: N[]): N[] {
  const complete = next.every((i) =>
    [i.qbItemId, i.qbAccountId, i.qbClassId, i.qbTaxCodeId].every((v) => v !== undefined));
  return complete ? next : carryOverCoding(previous, next);
}

/** What QuickBooks would reject about a PO's lines once an edit replaces `previous` with `next`. */
export function editedLineProblems(previous: CodableItem[], next: CodableItem[], lists: QbActiveLists): string[] {
  return codingForReplacement(previous, next)
    .flatMap((line, i) => lineProblems(line, lists).map((problem) => `Line ${i + 1} ${problem}`));
}

/** Removes coding keys, so a user without QuickBooks rights can't set them and existing coding is carried over. */
export function withoutCoding<N extends ItemCodingFields>(item: N): N {
  const { qbItemId, qbAccountId, qbClassId, qbTaxCodeId, ...rest } = item;
  return rest as N;
}

// The vendor picked on an edit screen. linkSupplier saves it on the supplier for every
// future order; otherwise it is used for this order only. null removes a one-off choice.
export const qbVendorChoiceSchema = z.object({
  vendorId: z.string().trim().min(1).max(50),
  linkSupplier: z.boolean(),
}).nullable().optional();
export type QbVendorChoice = z.infer<typeof qbVendorChoiceSchema>;

/** The QuickBooks vendor an order is sent to: its own one-off choice, else the supplier's link. */
export const effectiveQbVendorId = (orderVendorId: string | null | undefined, supplierVendorId: string | null | undefined) =>
  orderVendorId || supplierVendorId || null;

// Of the QuickBooks POs found under a PO number, the one that is really this PO: same
// number AND same vendor. The number alone isn't enough (QuickBooks shortens long numbers,
// and another supplier's PO may share one).
export function pickAdoptablePo(found: { Id: string; VendorRef?: { value?: string } }[], vendorId: string): string | null {
  return found.find((po) => po.VendorRef?.value === vendorId)?.Id ?? null;
}

// Pulls the account/class/VAT coding out of QuickBooks Bill, Purchase and PurchaseOrder
// records (only expense-account lines carry it).
export function extractQbLines(transactions: any[]): CodedLine[] {
  const lines: CodedLine[] = [];
  for (const txn of transactions) {
    for (const line of txn?.Line ?? []) {
      const itemDetail = line?.ItemBasedExpenseLineDetail;
      const detail = line?.AccountBasedExpenseLineDetail ?? itemDetail;
      if (!detail) continue;
      lines.push({
        itemId: itemDetail?.ItemRef?.value ?? null,
        accountId: detail.AccountRef?.value ?? null,
        classId: detail.ClassRef?.value ?? null,
        taxCodeId: detail.TaxCodeRef?.value ?? null,
      });
    }
  }
  return lines;
}

// ===== Supplier ↔ vendor matching =====
export interface PortalSupplierRef {
  id: number;
  name: string;
  email?: string | null;
  qbVendorId?: string | null;
}

export interface QbVendorRef {
  id: string;
  name: string;
  email?: string | null;
}

export interface VendorMatchResult {
  /** Safe to link without a person looking at it */
  confident: { supplierId: number; vendorId: string }[];
  /** Needs a person: no match, or several possible ones */
  review: { supplierId: number; candidates: QbVendorRef[] }[];
}

const COMPANY_WORDS = new Set(["ltd", "limited", "plc", "llp", "inc", "uk", "co", "company", "the"]);

export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !COMPANY_WORDS.has(w))
    .join(" ");
}

function normaliseEmail(email?: string | null): string {
  return (email ?? "").trim().toLowerCase();
}

export function matchVendors(suppliers: PortalSupplierRef[], vendors: QbVendorRef[]): VendorMatchResult {
  const byName = new Map<string, QbVendorRef[]>();
  const byEmail = new Map<string, QbVendorRef[]>();
  for (const v of vendors) {
    const n = normaliseName(v.name);
    if (n) byName.set(n, [...(byName.get(n) ?? []), v]);
    const e = normaliseEmail(v.email);
    if (e) byEmail.set(e, [...(byEmail.get(e) ?? []), v]);
  }

  const confident: VendorMatchResult["confident"] = [];
  const review: VendorMatchResult["review"] = [];

  for (const s of suppliers) {
    if (s.qbVendorId) continue; // already linked

    const name = normaliseName(s.name);
    const nameMatches = name ? byName.get(name) ?? [] : [];
    const emailMatches = byEmail.get(normaliseEmail(s.email)) ?? [];

    if (nameMatches.length === 1) {
      confident.push({ supplierId: s.id, vendorId: nameMatches[0].id });
    } else if (nameMatches.length === 0 && emailMatches.length === 1) {
      confident.push({ supplierId: s.id, vendorId: emailMatches[0].id });
    } else {
      const candidates = nameMatches.length > 0
        ? nameMatches
        : vendors
            .filter((v) => {
              const vn = normaliseName(v.name);
              return name && vn && (vn.includes(name) || name.includes(vn));
            })
            .slice(0, 5);
      review.push({ supplierId: s.id, candidates });
    }
  }

  // Two suppliers claiming the same vendor is never safe to auto-link.
  const claims = new Map<string, number>();
  for (const c of confident) claims.set(c.vendorId, (claims.get(c.vendorId) ?? 0) + 1);
  const safe: VendorMatchResult["confident"] = [];
  for (const c of confident) {
    if ((claims.get(c.vendorId) ?? 0) > 1) {
      const vendor = vendors.find((v) => v.id === c.vendorId);
      review.push({ supplierId: c.supplierId, candidates: vendor ? [vendor] : [] });
    } else {
      safe.push(c);
    }
  }

  return { confident: safe, review };
}

export interface QbCustomerRef {
  id: string;
  name: string;
  fullName: string;
  isProject: boolean;
}

// Suggests QuickBooks projects/customers for a portal project that isn't linked yet.
// Exact normalised matches first, then partial ones; real QuickBooks Projects before plain customers.
export function suggestQbCustomers<C extends QbCustomerRef>(
  project: { name: string; qbprojref?: string | null },
  customers: C[],
  limit = 5,
): C[] {
  const wanted = [project.qbprojref, project.name].map((w) => normaliseName(w ?? "")).filter(Boolean);
  if (wanted.length === 0) return [];
  const scored: { c: C; score: number }[] = [];
  for (const c of customers) {
    const names = [normaliseName(c.fullName), normaliseName(c.name)].filter(Boolean);
    let score = 0;
    if (wanted.some((w) => names.includes(w))) score = 2;
    else if (wanted.some((w) => names.some((n) => n.includes(w) || w.includes(n)))) score = 1;
    if (score > 0) scored.push({ c, score: score * 2 + (c.isProject ? 1 : 0) });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.c);
}
