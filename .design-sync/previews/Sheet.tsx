import {
  Badge,
  Button,
  Input,
  Label,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "civcon-ui";

export function OrderDetail() {
  return (
    <Sheet open>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>PO-1187</SheetTitle>
          <SheetDescription>
            Issued 14/07/2026 to Hanson Aggregates Ltd
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6 space-y-4">
          <div className="flex items-center gap-2">
            <Badge>Issued</Badge>
            <Badge variant="secondary">Awaiting delivery</Badge>
          </div>
          <Separator />
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Project</dt>
              <dd className="text-right font-medium text-foreground">
                A47 Blofield Bypass
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Requisition</dt>
              <dd className="text-right font-medium text-foreground">
                REQ-0841
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Deliver to</dt>
              <dd className="text-right font-medium text-foreground">
                Thetford Depot
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Requested by</dt>
              <dd className="text-right font-medium text-foreground">
                Ben Whitaker
              </dd>
            </div>
          </dl>
          <Separator />
          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-medium text-foreground">£11,900.00</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">VAT (20%)</span>
              <span className="font-medium text-foreground">£2,380.00</span>
            </div>
            <div className="flex justify-between gap-4 text-base">
              <span className="font-semibold text-foreground">Total</span>
              <span className="font-semibold text-foreground">£14,280.00</span>
            </div>
          </div>
        </div>
        <SheetFooter className="mt-6">
          <Button variant="outline">Download PDF</Button>
          <Button>Mark delivered</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function MobileFilters() {
  return (
    <Sheet open>
      <SheetContent side="bottom" className="h-96">
        <SheetHeader>
          <SheetTitle>Filter Requisitions</SheetTitle>
        </SheetHeader>
        <div className="mt-6 space-y-4">
          <div>
            <Label className="mb-3 block text-sm font-semibold text-foreground">
              Status
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="default">All</Button>
              <Button variant="outline">Pending approval</Button>
              <Button variant="outline">Approved</Button>
              <Button variant="outline">Rejected</Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filter-project">Project</Label>
            <Input
              id="filter-project"
              defaultValue="A47 Blofield Bypass"
            />
          </div>
        </div>
        <SheetFooter className="mt-6">
          <Button variant="outline">Clear all</Button>
          <Button>Apply filters</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function DepotPanel() {
  return (
    <Sheet open>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>Thetford Depot</SheetTitle>
          <SheetDescription>
            Unit 4, Burrell Way, Thetford, Norfolk IP24 3QS
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6 space-y-4 text-sm">
          <div>
            <p className="text-muted-foreground">Depot manager</p>
            <p className="font-medium text-foreground">Ade Fashola</p>
          </div>
          <Separator />
          <div>
            <p className="mb-2 text-muted-foreground">Open deliveries</p>
            <ul className="space-y-2">
              <li className="flex items-center justify-between rounded-lg border border-border p-3">
                <span className="font-medium text-foreground">PO-1187</span>
                <span className="text-muted-foreground">21/07/2026</span>
              </li>
              <li className="flex items-center justify-between rounded-lg border border-border p-3">
                <span className="font-medium text-foreground">PO-1192</span>
                <span className="text-muted-foreground">23/07/2026</span>
              </li>
            </ul>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
