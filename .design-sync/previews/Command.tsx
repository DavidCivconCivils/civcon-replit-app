import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "civcon-ui";
import { Building2, FileText, Package, Truck } from "lucide-react";

export function GlobalSearch() {
  return (
    <Command
      shouldFilter={false}
      className="w-96 rounded-xl border border-border shadow-md"
    >
      <CommandInput placeholder="Search orders, projects, suppliers..." />
      <CommandList>
        <CommandGroup heading="Purchase orders">
          <CommandItem>
            <Package className="mr-2 h-4 w-4" />
            PO-1187 — Hanson Aggregates Ltd
            <CommandShortcut>£14,280.00</CommandShortcut>
          </CommandItem>
          <CommandItem>
            <Package className="mr-2 h-4 w-4" />
            PO-1192 — Breedon Group
            <CommandShortcut>£8,940.00</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Requisitions">
          <CommandItem>
            <FileText className="mr-2 h-4 w-4" />
            REQ-0912 — Ben Whitaker
          </CommandItem>
          <CommandItem>
            <FileText className="mr-2 h-4 w-4" />
            REQ-0841 — Ade Fashola
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Depots">
          <CommandItem>
            <Truck className="mr-2 h-4 w-4" />
            Thetford Depot
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

export function SupplierPicker() {
  return (
    <Command
      shouldFilter={false}
      className="w-80 rounded-xl border border-border shadow-md"
    >
      <CommandInput placeholder="Search suppliers..." />
      <CommandList>
        <CommandGroup heading="Approved suppliers">
          <CommandItem>
            <Building2 className="mr-2 h-4 w-4" />
            Hanson Aggregates Ltd
          </CommandItem>
          <CommandItem>
            <Building2 className="mr-2 h-4 w-4" />
            Breedon Group plc
          </CommandItem>
          <CommandItem>
            <Building2 className="mr-2 h-4 w-4" />
            Jewson Builders Merchants
          </CommandItem>
          <CommandItem>
            <Building2 className="mr-2 h-4 w-4" />
            Speedy Hire plc
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

export function NoResults() {
  return (
    <Command className="w-80 rounded-xl border border-border shadow-md">
      <CommandInput defaultValue="PO-9999" />
      <CommandList>
        <CommandEmpty>No orders match PO-9999.</CommandEmpty>
      </CommandList>
    </Command>
  );
}

export function SearchPalette() {
  return (
    <CommandDialog open>
      <CommandInput placeholder="Jump to a project or order..." />
      <CommandList>
        <CommandGroup heading="Projects">
          <CommandItem>A47 Blofield Bypass (C-2291)</CommandItem>
          <CommandItem>Norwich Northern Distributor (C-2188)</CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Actions">
          <CommandItem>
            New requisition
            <CommandShortcut>Ctrl N</CommandShortcut>
          </CommandItem>
          <CommandItem>Raise purchase order</CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
