import * as React from "react";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "civcon-ui";

// ContextMenu has no controlled `open` prop — it opens from a real
// contextmenu event. Fire one at the trigger on mount so the card captures
// the menu instead of a bare row.
function useOpenOnMount() {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: Math.round(rect.right - 8),
        clientY: Math.round(rect.bottom - 6),
      }),
    );
  }, []);
  return ref;
}

export function OrderRowMenu() {
  const ref = useOpenOnMount();
  return (
    <ContextMenu modal={false}>
      <ContextMenuTrigger asChild>
        <div
          ref={ref}
          className="flex w-96 items-center justify-between rounded-lg border border-border bg-card p-4"
        >
          <div>
            <p className="font-medium text-foreground">PO-1187</p>
            <p className="text-sm text-muted-foreground">
              Hanson Aggregates Ltd
            </p>
          </div>
          <span className="text-sm font-medium text-foreground">
            £14,280.00
          </span>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuLabel>Purchase order</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuItem>
          Open order
          <ContextMenuShortcut>Enter</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem>Download PDF</ContextMenuItem>
        <ContextMenuItem>Resend to supplier</ContextMenuItem>
        <ContextMenuSub>
          <ContextMenuSubTrigger>Change depot</ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuItem>Thetford Depot</ContextMenuItem>
            <ContextMenuItem>Kings Lynn Depot</ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSeparator />
        <ContextMenuItem className="text-destructive">
          Cancel order
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function ColumnOptions() {
  const ref = useOpenOnMount();
  return (
    <ContextMenu modal={false}>
      <ContextMenuTrigger asChild>
        <div
          ref={ref}
          className="flex w-96 items-center gap-6 rounded-lg border border-border bg-muted px-4 py-3 text-sm font-medium text-muted-foreground"
        >
          <span>Requisition</span>
          <span>Project</span>
          <span>Value</span>
          <span>Status</span>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuLabel>Visible columns</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuCheckboxItem checked>Project</ContextMenuCheckboxItem>
        <ContextMenuCheckboxItem checked>Supplier</ContextMenuCheckboxItem>
        <ContextMenuCheckboxItem>Cost code</ContextMenuCheckboxItem>
        <ContextMenuSeparator />
        <ContextMenuLabel>Sort by</ContextMenuLabel>
        <ContextMenuRadioGroup value="value">
          <ContextMenuRadioItem value="date">
            Date requested
          </ContextMenuRadioItem>
          <ContextMenuRadioItem value="value">Order value</ContextMenuRadioItem>
        </ContextMenuRadioGroup>
      </ContextMenuContent>
    </ContextMenu>
  );
}
