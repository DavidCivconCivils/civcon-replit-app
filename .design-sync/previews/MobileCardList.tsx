import {
  Badge,
  Button,
  MobileCardItem,
  MobileCardList,
} from "civcon-ui";

export function PurchaseOrders() {
  return (
    <MobileCardList className="sm:block max-w-sm">
      <MobileCardItem>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-sm font-medium">PO-2041</p>
              <p className="text-xs text-muted-foreground">
                Hanson Aggregates
              </p>
            </div>
            <Badge>Issued</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-muted-foreground">Requisition #</p>
              <p className="font-mono">REQ-1187</p>
            </div>
            <div>
              <p className="text-muted-foreground">Total</p>
              <p className="font-medium tabular-nums">£18,420.00</p>
            </div>
            <div>
              <p className="text-muted-foreground">Issue date</p>
              <p>14 May 2025</p>
            </div>
            <div>
              <p className="text-muted-foreground">Project</p>
              <p>Ravenswood Viaduct</p>
            </div>
          </div>
        </div>
      </MobileCardItem>
      <MobileCardItem>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-sm font-medium">PO-2042</p>
              <p className="text-xs text-muted-foreground">Speedy Hire</p>
            </div>
            <Badge variant="secondary">Awaiting FC</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-muted-foreground">Requisition #</p>
              <p className="font-mono">REQ-1188</p>
            </div>
            <div>
              <p className="text-muted-foreground">Total</p>
              <p className="font-medium tabular-nums">£4,975.50</p>
            </div>
            <div>
              <p className="text-muted-foreground">Issue date</p>
              <p>16 May 2025</p>
            </div>
            <div>
              <p className="text-muted-foreground">Project</p>
              <p>A38 Culvert Renewal</p>
            </div>
          </div>
        </div>
      </MobileCardItem>
      <MobileCardItem>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-sm font-medium">PO-2043</p>
              <p className="text-xs text-muted-foreground">Travis Perkins</p>
            </div>
            <Badge variant="destructive">Cancelled</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-muted-foreground">Requisition #</p>
              <p className="font-mono">REQ-1190</p>
            </div>
            <div>
              <p className="text-muted-foreground">Total</p>
              <p className="font-medium tabular-nums">£2,310.75</p>
            </div>
            <div>
              <p className="text-muted-foreground">Issue date</p>
              <p>19 May 2025</p>
            </div>
            <div>
              <p className="text-muted-foreground">Project</p>
              <p>Tyneside Depot Yard</p>
            </div>
          </div>
        </div>
      </MobileCardItem>
    </MobileCardList>
  );
}

export function SuppliersWithActions() {
  return (
    <MobileCardList className="sm:block max-w-sm">
      <MobileCardItem>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Aggregate Industries</p>
              <p className="text-xs text-muted-foreground">
                Materials · Leeds North
              </p>
            </div>
            <Badge variant="outline">Approved</Badge>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline">
              View
            </Button>
            <Button size="sm">Raise requisition</Button>
          </div>
        </div>
      </MobileCardItem>
      <MobileCardItem>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Speedy Hire</p>
              <p className="text-xs text-muted-foreground">
                Plant hire · Tyneside
              </p>
            </div>
            <Badge variant="secondary">Insurance due</Badge>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline">
              View
            </Button>
            <Button size="sm">Raise requisition</Button>
          </div>
        </div>
      </MobileCardItem>
      <MobileCardItem>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Jewson</p>
              <p className="text-xs text-muted-foreground">
                Materials · Bristol West
              </p>
            </div>
            <Badge variant="outline">Approved</Badge>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline">
              View
            </Button>
            <Button size="sm">Raise requisition</Button>
          </div>
        </div>
      </MobileCardItem>
    </MobileCardList>
  );
}

export function SingleItem() {
  return (
    <MobileCardList className="sm:block max-w-sm">
      <MobileCardItem>
        <div className="space-y-2">
          <p className="text-sm font-medium">Kirkstall Footbridge</p>
          <p className="text-xs text-muted-foreground">
            Contract CIV-2025-020 · Site manager Priya Raval
          </p>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Committed to date</span>
            <span className="font-medium tabular-nums">£61,940</span>
          </div>
        </div>
      </MobileCardItem>
    </MobileCardList>
  );
}
