// Works out the next PO number after the last one created (e.g. CCE90123 -> CCE90124).
// Pure: no database or QuickBooks access, so it is easy to test.
// Any company's format works: the trailing digits are counted up and whatever comes before
// them (CCE9, PO-, ABC-2026-, or nothing at all) is kept as is.
const TRAILING_DIGITS = /^(.*?)(\d+)$/;

// `numbers` must be newest first. Uses the most recently created number that ends in digits
// and adds one, keeping the zero padding. Free text with no trailing digits is skipped.
// Returns null when there is nothing to continue from.
export function nextPoNumber(numbers: string[]): string | null {
  for (const raw of numbers) {
    const match = TRAILING_DIGITS.exec((raw ?? "").trim());
    if (!match) continue;
    const next = (BigInt(match[2]) + 1n).toString();
    return `${match[1]}${next.padStart(match[2].length, "0")}`;
  }
  return null;
}
