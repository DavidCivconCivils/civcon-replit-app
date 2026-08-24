import { Button } from "civcon-ui";
import { Plus, Download, Trash2 } from "lucide-react";

export function Variants() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button>Raise requisition</Button>
      <Button variant="secondary">Save draft</Button>
      <Button variant="outline">Export</Button>
      <Button variant="ghost">Cancel</Button>
      <Button variant="success">Approve</Button>
      <Button variant="warn">Put on hold</Button>
      <Button variant="destructive">Delete order</Button>
      <Button variant="link">View audit trail</Button>
    </div>
  );
}

export function Sizes() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm">Small</Button>
      <Button size="default">Default</Button>
      <Button size="lg">Large</Button>
      <Button size="xl">Extra large</Button>
      <Button size="icon" aria-label="Add line item">
        <Plus />
      </Button>
    </div>
  );
}

export function WithIcons() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button>
        <Plus />
        New purchase order
      </Button>
      <Button variant="outline">
        <Download />
        Download PDF
      </Button>
      <Button variant="destructive">
        <Trash2 />
        Remove supplier
      </Button>
    </div>
  );
}

export function Disabled() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button disabled>Send to supplier</Button>
      <Button variant="outline" disabled>
        Export
      </Button>
      <Button variant="destructive" disabled>
        Delete order
      </Button>
    </div>
  );
}
