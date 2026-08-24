import * as React from "react";
import { DropdownPortal, Input, Label } from "civcon-ui";
import { Plus } from "lucide-react";

// DropdownPortal is CivCon's own non-Radix portal: it positions itself from a
// live trigger element, so the preview holds the trigger node in state to
// force one re-render once the DOM node exists.
function useTriggerRef() {
  const [node, setNode] = React.useState<HTMLElement | null>(null);
  const ref = React.useMemo(
    () => ({ current: node }) as React.RefObject<HTMLElement>,
    [node],
  );
  return { setNode, ref, ready: node !== null };
}

const CATALOG = [
  { name: "Type 1 MOT sub-base", price: "18.40", unit: "Ton" },
  { name: "Ready-mix concrete C32/40", price: "126.00", unit: "Cubic Meter" },
  { name: "HB kerb 125 x 255mm", price: "9.85", unit: "Each" },
];

export function SupplierItemLookup() {
  const { setNode, ref, ready } = useTriggerRef();
  return (
    <div className="w-96 space-y-1.5 pb-80">
      <Label htmlFor="item-desc">Item description</Label>
      <Input
        id="item-desc"
        ref={setNode as never}
        defaultValue="Type 1"
        autoComplete="off"
      />
      <DropdownPortal
        isOpen={ready}
        onClose={() => {}}
        triggerRef={ref}
        maxHeight="18rem"
      >
        {CATALOG.map((item) => (
          <div
            key={item.name}
            className="cursor-pointer border-b border-border px-4 py-3 text-sm last:border-b-0"
          >
            <div className="font-medium text-foreground">{item.name}</div>
            <div className="mt-1 text-xs text-muted-foreground">
              £{item.price} per {item.unit}
            </div>
          </div>
        ))}
        <div className="flex items-center border-t border-border px-4 py-3 text-sm font-medium text-primary">
          <Plus className="mr-2 h-4 w-4" />
          Add "Type 1" to the Hanson catalog
        </div>
      </DropdownPortal>
    </div>
  );
}

export function UnitPicker() {
  const { setNode, ref, ready } = useTriggerRef();
  return (
    <div className="w-64 space-y-1.5 pb-72">
      <Label htmlFor="item-unit">Unit</Label>
      <Input
        id="item-unit"
        ref={setNode as never}
        defaultValue="Ton"
        autoComplete="off"
      />
      <DropdownPortal
        isOpen={ready}
        onClose={() => {}}
        triggerRef={ref}
        maxHeight="15rem"
      >
        {["Each", "Ton", "Cubic Meter", "Linear Meter", "Pack", "Day"].map(
          (unit) => (
            <div
              key={unit}
              className="cursor-pointer border-b border-border px-4 py-2 text-sm text-foreground last:border-b-0"
            >
              {unit}
            </div>
          ),
        )}
      </DropdownPortal>
    </div>
  );
}
