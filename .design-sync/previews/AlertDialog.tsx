import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Label,
  Separator,
  Textarea,
} from "civcon-ui";
import { AlertTriangle } from "lucide-react";

export function DeleteOrder() {
  return (
    <AlertDialog open>
      <AlertDialogContent className="max-w-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            Delete Purchase Order
          </AlertDialogTitle>
          <AlertDialogDescription>
            You are about to permanently delete this purchase order. This action
            cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-muted p-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">PO-1187</span>
              <Badge variant="secondary">Issued</Badge>
            </div>
            <Separator className="my-3" />
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Supplier</dt>
                <dd className="font-medium text-foreground">
                  Hanson Aggregates Ltd
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Project</dt>
                <dd className="font-medium text-foreground">
                  A47 Blofield Bypass (C-2291)
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Requisition</dt>
                <dd className="font-medium text-foreground">REQ-0841</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Order value</dt>
                <dd className="font-medium text-foreground">£14,280.00</dd>
              </div>
            </dl>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="delete-reason">Reason for deletion</Label>
            <Textarea
              id="delete-reason"
              defaultValue="Duplicate of PO-1189 raised against the same requisition."
            />
          </div>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel>Keep order</AlertDialogCancel>
          <AlertDialogAction>Delete purchase order</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function RejectRequisition() {
  return (
    <AlertDialog open>
      <AlertDialogContent className="max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>Reject REQ-0912?</AlertDialogTitle>
          <AlertDialogDescription>
            Ben Whitaker (Site Manager, Thetford Depot) will be notified by email
            and the requisition returned to draft for amendment.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="reject-note">Note to requester</Label>
          <Textarea
            id="reject-note"
            defaultValue="Concrete volume exceeds the remaining allowance on cost code 4120. Please re-submit against the Q3 budget."
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction>Reject requisition</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DeactivateSupplier() {
  return (
    <AlertDialog open>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Deactivate Breedon Group?</AlertDialogTitle>
          <AlertDialogDescription>
            The supplier will be hidden from new requisitions. Their 3 open
            purchase orders totalling £48,905.00 stay active until delivered.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction>Deactivate</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
