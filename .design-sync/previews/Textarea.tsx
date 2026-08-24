import { Label, Textarea } from "civcon-ui";

export function Basic() {
  return (
    <div className="w-96">
      <Textarea placeholder="Add a note for the supplier…" />
    </div>
  );
}

export function WithLabel() {
  return (
    <div className="w-96 space-y-1.5">
      <Label htmlFor="delivery-instructions">Delivery instructions</Label>
      <Textarea
        id="delivery-instructions"
        defaultValue="Deliver to the Ravenswood Viaduct south compound. HIAB required — no forklift on site. Report to the site manager at gate 2 before unloading."
      />
      <p className="text-xs text-muted-foreground">
        Printed on the purchase order PDF sent to the supplier.
      </p>
    </div>
  );
}

export function Rows() {
  return (
    <div className="w-96 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="short-note">Approval note</Label>
        <Textarea id="short-note" rows={2} defaultValue="Approved against the Q2 groundworks budget." />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="long-note">Rejection reason</Label>
        <Textarea
          id="long-note"
          rows={6}
          defaultValue={"Line 3 (C40 ready-mix, 12m3) exceeds the agreed schedule of rates.\n\nPlease re-quote against the Hanson Aggregates framework and resubmit for Financial Controller review."}
        />
      </div>
    </div>
  );
}

export function Invalid() {
  return (
    <div className="w-96 space-y-1.5">
      <Label htmlFor="variation-reason">Variation reason</Label>
      <Textarea
        id="variation-reason"
        aria-invalid
        className="border-destructive"
        placeholder="Explain why the order value has changed"
      />
      <p className="text-xs text-destructive">
        A reason is required for variations above £5,000.
      </p>
    </div>
  );
}

export function Disabled() {
  return (
    <div className="w-96 space-y-1.5">
      <Label htmlFor="locked-note">Supplier note</Label>
      <Textarea
        id="locked-note"
        disabled
        defaultValue="Locked once the purchase order has been issued to Hanson Aggregates."
      />
    </div>
  );
}
