import { cn, formatCurrency } from "@/lib/utils";
import { CatalogGroup, priceOf } from "./catalogGroups";

interface Props {
  group: CatalogGroup;
  selected: boolean;
  selectedItemId: number | null;
  onSelect: (groupKey: string, itemId: number) => void;
}

/** One product with each supplier's price side by side; the cheapest is marked. */
export function CatalogGroupRow({ group, selected, selectedItemId, onSelect }: Props) {
  const compare = group.offers.length > 1;
  return (
    <div
      className={cn("rounded-xl px-3 py-3", selected && "bg-primary/10")}
      data-testid={`group-catalog-${group.offers[0].id}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 break-words font-semibold">{group.name}</h3>
        <span className="shrink-0 text-xs text-muted-foreground">
          per {group.unit} · {group.offers.length} {group.offers.length === 1 ? "supplier" : "suppliers"}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {group.offers.map((item, i) => {
          const best = compare && i === 0;
          const active = selected && item.id === selectedItemId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(group.key, item.id)}
              aria-pressed={active}
              data-testid={`button-offer-${item.id}`}
              className={cn(
                "min-h-[44px] rounded-lg border px-3 py-1.5 text-left text-xs transition-colors",
                best
                  ? "border-green-500 bg-green-100 text-green-900 dark:border-green-600 dark:bg-green-950 dark:text-green-200"
                  : "border-border bg-background/60 hover:bg-muted",
                active && "ring-2 ring-primary",
              )}
            >
              <span className="block max-w-[10rem] truncate">{item.supplier.name}</span>
              <b className="block text-sm tabular-nums">{formatCurrency(priceOf(item))}</b>
            </button>
          );
        })}
      </div>
    </div>
  );
}
