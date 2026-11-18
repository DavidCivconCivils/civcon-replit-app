import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { CatalogItem, priceOf, splitKeywords } from "./catalogGroups";

function updatedAgo(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : formatDistanceToNow(d, { addSuffix: true });
}

/** Details for the selected supplier offer. Used as the side panel and inline on small screens. */
export function CatalogDetail({ item }: { item: CatalogItem }) {
  const keywords = splitKeywords(item.keywords);
  const updated = updatedAgo(item.updatedAt);
  return (
    <div className="space-y-3" data-testid="catalog-detail">
      <span className="inline-flex rounded-md bg-primary/10 px-2 py-1 text-sm font-medium text-primary">
        {item.supplier.name}
      </span>
      <h2 className="break-words text-lg font-bold leading-tight">{item.itemName}</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Price</dt>
        <dd className="text-right tabular-nums">
          <span className="font-semibold">{formatCurrency(priceOf(item))}</span> / {item.unit}
        </dd>
        <dt className="text-muted-foreground">Description</dt>
        <dd className="min-w-0 break-words text-right">{item.description || "—"}</dd>
        {updated && (
          <>
            <dt className="text-muted-foreground">Updated</dt>
            <dd className="text-right">{updated}</dd>
          </>
        )}
      </dl>
      {keywords.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {keywords.map((k) => (
            <span key={k} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {k}
            </span>
          ))}
        </div>
      )}
      <Button asChild className="w-full">
        <Link href={`/supplier-items?supplier=${item.supplierId}`} data-testid={`link-supplier-items-${item.id}`}>
          Open {item.supplier.name} items <ArrowRight className="ml-1 h-4 w-4" />
        </Link>
      </Button>
    </div>
  );
}
