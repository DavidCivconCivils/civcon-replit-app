// A stable fingerprint of a requisition's lines, used to spot an accidental double submit.
export interface FingerprintItem {
  description: string;
  quantity: string | number;
  unitPrice: string | number;
}

const num = (v: string | number) => (Number(v) || 0).toFixed(3);

export function itemsFingerprint(items: FingerprintItem[]): string {
  return items
    .map((i) => `${i.description.trim().toLowerCase()}|${num(i.quantity)}|${num(i.unitPrice)}`)
    .sort()
    .join("\n");
}
