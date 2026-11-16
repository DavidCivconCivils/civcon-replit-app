// Works out the next PO number after the last one created (e.g. CCE90123 -> CCE90124).
// Pure: no database or QuickBooks access, so it is easy to test.
const SEQUENCED = /^([A-Za-z]+)(\d+)$/;

// `numbers` must be newest first. Uses the most recently created number that looks like
// PREFIX + digits and adds one, keeping the zero padding. Plain numbers (QuickBooks' own auto
// numbers) and free text are skipped. Returns null when there is nothing to continue from.
export function nextPoNumber(numbers: string[]): string | null {
  for (const raw of numbers) {
    const match = SEQUENCED.exec((raw ?? "").trim());
    if (!match) continue;
    const value = Number(match[2]);
    if (!Number.isSafeInteger(value)) continue;
    return `${match[1]}${String(value + 1).padStart(match[2].length, "0")}`;
  }
  return null;
}
