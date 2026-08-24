import { Separator } from "civcon-ui";

export function Horizontal() {
  return (
    <div className="w-80">
      <div className="space-y-1">
        <h4 className="text-sm font-medium leading-none">Ravenswood Viaduct</h4>
        <p className="text-sm text-muted-foreground">
          Highways framework · Depot 3 · Site manager M. Okafor
        </p>
      </div>
      <Separator className="my-4" />
      <div className="flex h-5 items-center space-x-4 text-sm">
        <div>Requisitions</div>
        <Separator orientation="vertical" />
        <div>Orders</div>
        <Separator orientation="vertical" />
        <div>Deliveries</div>
      </div>
    </div>
  );
}

export function Vertical() {
  return (
    <div className="flex h-16 items-center space-x-4 text-sm">
      <div>
        <div className="text-muted-foreground">Committed</div>
        <div className="font-medium">£412,880</div>
      </div>
      <Separator orientation="vertical" />
      <div>
        <div className="text-muted-foreground">Invoiced</div>
        <div className="font-medium">£286,140</div>
      </div>
      <Separator orientation="vertical" />
      <div>
        <div className="text-muted-foreground">Outstanding</div>
        <div className="font-medium">£126,740</div>
      </div>
    </div>
  );
}

export function InList() {
  return (
    <div className="w-80 rounded-lg border border-border">
      <div className="px-4 py-3 text-sm">
        <div className="font-medium">PO-1187 — Hanson Aggregates</div>
        <div className="text-muted-foreground">£18,420.00 · due 21 May 2025</div>
      </div>
      <Separator />
      <div className="px-4 py-3 text-sm">
        <div className="font-medium">PO-1188 — Speedy Hire</div>
        <div className="text-muted-foreground">£3,960.00 · due 23 May 2025</div>
      </div>
      <Separator />
      <div className="px-4 py-3 text-sm">
        <div className="font-medium">PO-1191 — Travis Perkins</div>
        <div className="text-muted-foreground">£7,215.50 · due 28 May 2025</div>
      </div>
    </div>
  );
}
