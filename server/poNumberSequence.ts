// Works out the next PO number in a company's own sequence (e.g. CCE90123 -> CCE90124).
// Pure: no database or QuickBooks access, so it is easy to test.
const SEQUENCED = /^([A-Za-z]+)(\d+)$/;

// `numbers` must be newest first. The prefix is taken from the newest number that looks like
// PREFIX + digits; plain numbers (QuickBooks' own auto numbers) and free text are ignored.
// Returns null when there is nothing to continue from.
export function nextPoNumber(numbers: string[]): string | null {
  let prefix: string | null = null;
  let highest = -1;
  let width = 0;

  for (const raw of numbers) {
    const match = SEQUENCED.exec((raw ?? "").trim());
    if (!match) continue;
    if (prefix === null) prefix = match[1];
    if (match[1] !== prefix) continue;
    const value = Number(match[2]);
    if (!Number.isSafeInteger(value)) continue;
    if (value > highest) {
      highest = value;
      width = match[2].length;
    }
  }

  if (prefix === null || highest < 0) return null;
  return `${prefix}${String(highest + 1).padStart(width, "0")}`;
}
