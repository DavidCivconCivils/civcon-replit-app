import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface BulkActionBarProps {
  /** Number of currently-selected items. The bar hides itself when 0. */
  count: number;
  /** Clears the current selection. */
  onClear: () => void;
  /** Action buttons (right-aligned). */
  children: React.ReactNode;
  className?: string;
  /** Singular/plural noun for the count label, e.g. "requisition". */
  itemNoun?: string;
}

/**
 * Sticky bar shown while a multi-select is active. Surfaces the selection
 * count + a clear control on the left and bulk action buttons on the right.
 * Pure markup; only re-renders on selection change.
 */
export function BulkActionBar({
  count,
  onClear,
  children,
  className,
  itemNoun = "item",
}: BulkActionBarProps) {
  if (count <= 0) return null;

  return (
    <div
      className={cn(
        "sticky top-2 z-20 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-elevated px-3 py-2 shadow-md",
        className,
      )}
      role="region"
      aria-label="Bulk actions"
      data-testid="bulk-action-bar"
    >
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={onClear}
          aria-label="Clear selection"
          className="h-8 w-8"
          data-testid="button-clear-selection"
        >
          <X className="h-4 w-4" />
        </Button>
        <span className="text-sm font-medium text-foreground">
          {count} {itemNoun}
          {count === 1 ? "" : "s"} selected
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
