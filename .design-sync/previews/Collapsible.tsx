import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "civcon-ui";
import { ChevronDown, ChevronsUpDown } from "lucide-react";

export function DeliveryNotes() {
  return (
    <Collapsible open className="w-full max-w-md space-y-2">
      <div className="flex items-center justify-between rounded-md border px-4 py-2">
        <h4 className="text-sm font-semibold">
          PO-1187 — 3 delivery notes
        </h4>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm">
            <ChevronsUpDown className="h-4 w-4" />
          </Button>
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent className="space-y-2">
        <div className="rounded-md border px-4 py-2 text-sm">
          DN-40218 · 40t MOT Type 1 · signed by R. Ellison
        </div>
        <div className="rounded-md border px-4 py-2 text-sm">
          DN-40219 · 18t C32/40 ready-mix · signed by R. Ellison
        </div>
        <div className="rounded-md border px-4 py-2 text-sm">
          DN-40224 · A393 mesh, 240 lin. m · awaiting signature
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function ClosedState() {
  return (
    <Collapsible open={false} className="w-full max-w-md space-y-2">
      <div className="flex items-center justify-between rounded-md border px-4 py-2">
        <h4 className="text-sm font-semibold">Advanced filters</h4>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm">
            <ChevronDown className="h-4 w-4" />
          </Button>
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent className="rounded-md border px-4 py-2 text-sm text-muted-foreground">
        Filter by depot, site manager and works type.
      </CollapsibleContent>
    </Collapsible>
  );
}

export function SidebarSection() {
  return (
    <Collapsible open className="w-64 space-y-1">
      <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground">
        <span>Procurement</span>
        <ChevronDown className="h-4 w-4" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-1 pl-3">
        <div className="rounded-md px-3 py-1.5 text-sm text-muted-foreground">
          Requisitions
        </div>
        <div className="rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground">
          Purchase orders
        </div>
        <div className="rounded-md px-3 py-1.5 text-sm text-muted-foreground">
          Suppliers
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
