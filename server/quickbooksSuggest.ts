// Per-line QuickBooks coding suggestions from what was used before. Pure: no database
// or network access, so it can be tested on its own.
import { tallyCoding, type CodedLine } from "./quickbooksCoding";

/** A coded requisition/PO line from the portal's own history. */
export interface HistoryLine extends CodedLine {
  description: string;
  supplierId: number | null;
  projectId: number;
}

export interface LineSuggestion {
  key: string;
  itemId: string | null;
  accountId: string | null;
  classId: string | null;
  taxCodeId: string | null;
}

const STOP_WORDS = new Set(["the", "a", "an", "of", "and", "to", "for", "with", "x", "each", "no", "nr", "per"]);

/** Lower-case words and numbers only, with filler words dropped. */
export function descriptionTokens(description: string): string[] {
  return description
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !STOP_WORDS.has(w));
}

/** Same description once case, spacing and punctuation are ignored, or a strong overlap of words. */
export function descriptionsMatch(a: string, b: string): boolean {
  const ta = descriptionTokens(a);
  const tb = descriptionTokens(b);
  if (ta.length === 0 || tb.length === 0) return false;
  const setB = new Set(tb);
  const shared = new Set(ta.filter((w) => setB.has(w))).size;
  const larger = Math.max(new Set(ta).size, setB.size);
  return shared / larger >= 0.75;
}

/**
 * Projects follow their contract number: 3xxx is Class "3000…", 4xxx is "4000…", and so on.
 * Returns the id of the Class whose name (or a parent segment of it) starts with that number.
 */
export function classFromContractNumber(contractNumber: string | null | undefined, classes: { id: string; name: string }[]): string | null {
  const first = (contractNumber ?? "").trim().match(/^\d/)?.[0];
  if (!first) return null;
  const wanted = new RegExp(`(^|:)\\s*${first}000\\b`);
  return classes.find((c) => wanted.test(c.name))?.id ?? null;
}

const hasCode = (l: CodedLine) => !!(l.itemId || l.accountId);

interface SuggestInput {
  lines: { key: string; description: string }[];
  /** The portal's coded lines, newest first */
  history: HistoryLine[];
  /** Lines from the supplier's QuickBooks transactions, newest first */
  qbLines: CodedLine[];
  supplierId: number | null;
  project: { id: number; contractNumber: string | null } | null;
  classes: { id: string; name: string }[];
}

/** Class for the whole order: the project's latest, else its contract-number prefix. */
function suggestClass({ history, project, classes }: Pick<SuggestInput, "history" | "project" | "classes">): string | null {
  if (!project) return null;
  return history.find((h) => h.projectId === project.id && h.classId)?.classId
    ?? classFromContractNumber(project.contractNumber, classes);
}

export function suggestLines(input: SuggestInput): LineSuggestion[] {
  const { lines, history, qbLines, supplierId } = input;
  const classId = suggestClass(input);
  const qb = tallyCoding([], qbLines);
  const supplierHistory = supplierId ? history.filter((h) => h.supplierId === supplierId) : [];

  return lines.map(({ key, description }) => {
    // Most specific first: same supplier and wording, any supplier with that wording,
    // the supplier's latest coding, then QuickBooks history.
    const candidates: (CodedLine | undefined)[] = [
      supplierHistory.find((h) => descriptionsMatch(h.description, description) && hasCode(h)),
      history.find((h) => descriptionsMatch(h.description, description) && hasCode(h)),
      supplierHistory.find(hasCode),
      qb,
    ];
    const sources = candidates.filter((s): s is CodedLine => !!s);

    const code = sources.find(hasCode);
    const tax = sources.find((s) => s.taxCodeId);
    return {
      key,
      itemId: code?.itemId ?? null,
      accountId: code?.itemId ? null : code?.accountId ?? null,
      classId,
      taxCodeId: tax?.taxCodeId ?? null,
    };
  });
}
