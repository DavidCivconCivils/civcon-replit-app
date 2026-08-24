import { Input, Label } from "civcon-ui";
import { Search } from "lucide-react";

export function Basic() {
  return (
    <div className="w-80">
      <Input placeholder="Search purchase orders, suppliers or projects" />
    </div>
  );
}

export function WithLabel() {
  return (
    <div className="w-80 space-y-1.5">
      <Label htmlFor="po-ref">Purchase order reference</Label>
      <Input id="po-ref" defaultValue="PO-1187" />
      <p className="text-xs text-muted-foreground">
        Generated automatically when Finance raises the order.
      </p>
    </div>
  );
}

export function Types() {
  return (
    <div className="grid grid-cols-2 gap-4 w-96">
      <div className="space-y-1.5">
        <Label htmlFor="order-value">Order value</Label>
        <Input id="order-value" type="number" defaultValue="18420.00" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="delivery-date">Delivery date</Label>
        <Input id="delivery-date" type="date" defaultValue="2025-05-21" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="site-email">Site manager email</Label>
        <Input
          id="site-email"
          type="email"
          defaultValue="m.okafor@civcon.co.uk"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="search-suppliers">Find supplier</Label>
        <Input id="search-suppliers" type="search" placeholder="Hanson…" />
      </div>
    </div>
  );
}

export function Invalid() {
  return (
    <div className="w-80 space-y-1.5">
      <Label htmlFor="net-total">Net total</Label>
      <Input
        id="net-total"
        aria-invalid
        className="border-destructive"
        defaultValue="-2,400.00"
      />
      <p className="text-xs text-destructive">
        Net total must be greater than zero.
      </p>
    </div>
  );
}

export function Disabled() {
  return (
    <div className="w-80 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="raised-by">Raised by</Label>
        <Input id="raised-by" defaultValue="Sarah Whitfield" disabled />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="depot">Depot</Label>
        <Input id="depot" placeholder="Assigned on approval" disabled />
      </div>
    </div>
  );
}

export function ReadOnly() {
  return (
    <div className="w-80 space-y-1.5">
      <Label htmlFor="contract-no">Contract number</Label>
      <Input id="contract-no" defaultValue="CIV-2024-0416" readOnly />
    </div>
  );
}
