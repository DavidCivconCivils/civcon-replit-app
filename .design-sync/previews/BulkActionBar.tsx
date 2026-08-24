import { BulkActionBar, Button } from "civcon-ui";
import { CheckCircle2, Download, Send, Trash2, XCircle } from "lucide-react";

function noop() {}

export function Basic() {
  return (
    <BulkActionBar count={4} itemNoun="requisition" onClear={noop}>
      <Button size="sm" variant="success">
        <CheckCircle2 />
        Approve
      </Button>
      <Button size="sm" variant="outline">
        <XCircle />
        Reject
      </Button>
    </BulkActionBar>
  );
}

export function SingleSelection() {
  return (
    <BulkActionBar count={1} itemNoun="purchase order" onClear={noop}>
      <Button size="sm">
        <Send />
        Send to supplier
      </Button>
      <Button size="sm" variant="outline">
        <Download />
        Download PDFs
      </Button>
    </BulkActionBar>
  );
}

export function ManyActions() {
  return (
    <BulkActionBar count={23} itemNoun="purchase order" onClear={noop}>
      <Button size="sm">
        <Send />
        Send to suppliers
      </Button>
      <Button size="sm" variant="outline">
        <Download />
        Export CSV
      </Button>
      <Button size="sm" variant="outline">
        Assign to Depot 3
      </Button>
      <Button size="sm" variant="destructive">
        <Trash2 />
        Delete drafts
      </Button>
    </BulkActionBar>
  );
}

export function OverTable() {
  return (
    <div className="w-full">
      <BulkActionBar count={2} itemNoun="supplier" onClear={noop}>
        <Button size="sm" variant="outline">
          Assign depot
        </Button>
        <Button size="sm" variant="destructive">
          <Trash2 />
          Archive
        </Button>
      </BulkActionBar>
      <div className="rounded-lg border border-border text-sm">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="font-medium">Hanson Aggregates</span>
          <span className="text-muted-foreground">Depot 3 · Aggregates</span>
        </div>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="font-medium">Speedy Hire</span>
          <span className="text-muted-foreground">Depot 1 · Plant hire</span>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="font-medium">Travis Perkins</span>
          <span className="text-muted-foreground">Depot 2 · Materials</span>
        </div>
      </div>
    </div>
  );
}
