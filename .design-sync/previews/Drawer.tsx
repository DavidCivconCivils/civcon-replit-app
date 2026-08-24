import {
  Badge,
  Button,
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  Label,
  Separator,
  Textarea,
} from "civcon-ui";

export function ConfirmDelivery() {
  return (
    <Drawer open modal={false}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Confirm delivery — PO-1187</DrawerTitle>
          <DrawerDescription>
            Hanson Aggregates Ltd · Thetford Depot · 21/07/2026
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-4 px-4">
          <div className="flex items-center gap-2">
            <Badge>Issued</Badge>
            <Badge variant="secondary">3 line items</Badge>
          </div>
          <Separator />
          <div className="space-y-1.5">
            <Label htmlFor="delivery-note">Delivery note number</Label>
            <Textarea
              id="delivery-note"
              defaultValue="DN-448201 — 24 tonnes Type 1 MOT received, 1 pallet short on kerb units."
            />
          </div>
        </div>
        <DrawerFooter>
          <Button>Mark as delivered</Button>
          <Button variant="outline">Cancel</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

export function OrderActionsMobile() {
  return (
    <Drawer open modal={false}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>REQ-0912</DrawerTitle>
          <DrawerDescription>
            Raised by Ben Whitaker · £6,415.50
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-2 px-4">
          <Button variant="outline" className="w-full justify-start">
            View requisition
          </Button>
          <Button variant="outline" className="w-full justify-start">
            Raise purchase order
          </Button>
          <Button variant="outline" className="w-full justify-start">
            Email to supplier
          </Button>
        </div>
        <DrawerFooter>
          <Button variant="destructive">Reject requisition</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
