import { SupplierItem, Supplier } from "@shared/schema";

export type CatalogItem = SupplierItem & { supplier: Supplier };

export interface CatalogGroup {
  key: string;
  name: string;
  unit: string;
  /** Offers from each supplier, cheapest first. */
  offers: CatalogItem[];
}

export const priceOf = (item: CatalogItem) => parseFloat(item.unitPrice.toString());

/**
 * Groups items that are the same product (same name and unit, ignoring case) so
 * suppliers' prices can sit side by side. Keeps the order the server returned
 * (sorted by product name), and merges rows that arrive on later pages.
 */
export function groupCatalogItems(items: CatalogItem[]): CatalogGroup[] {
  const map = new Map<string, CatalogGroup>();
  for (const item of items) {
    const key = `${item.itemName.trim().toLowerCase()}|${item.unit.trim().toLowerCase()}`;
    let group = map.get(key);
    if (!group) {
      group = { key, name: item.itemName.trim(), unit: item.unit.trim(), offers: [] };
      map.set(key, group);
    }
    group.offers.push(item);
  }
  const groups = Array.from(map.values());
  for (const g of groups) g.offers.sort((a, b) => priceOf(a) - priceOf(b) || a.supplier.name.localeCompare(b.supplier.name));
  return groups;
}

export function splitKeywords(keywords: string | null | undefined): string[] {
  return (keywords ?? "")
    .split(/[,;\n]/)
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 8);
}
