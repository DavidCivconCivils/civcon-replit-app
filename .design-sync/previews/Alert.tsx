import { Alert, AlertTitle, AlertDescription } from "civcon-ui";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

export function Default() {
  return (
    <div className="w-full max-w-xl">
      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Supplier details will cascade</AlertTitle>
        <AlertDescription>
          Updating Travis Perkins here also updates the 14 open purchase orders that reference
          this supplier. Issued orders keep the address they were sent with.
        </AlertDescription>
      </Alert>
    </div>
  );
}

export function Destructive() {
  return (
    <div className="w-full max-w-xl">
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Could not raise the purchase order</AlertTitle>
        <AlertDescription>
          REQ-2026-0417 has not been approved by the Financial Controller. Approve it in the
          Awaiting FC workspace, then try again.
        </AlertDescription>
      </Alert>
    </div>
  );
}

export function Variants() {
  return (
    <div className="w-full max-w-xl space-y-3">
      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Default</AlertTitle>
        <AlertDescription>
          The delivery date you chose is a bank holiday — the supplier may deliver the next
          working day.
        </AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Destructive</AlertTitle>
        <AlertDescription>
          Two line items are missing a unit price. Add them before submitting for approval.
        </AlertDescription>
      </Alert>
    </div>
  );
}

export function WithoutIcon() {
  return (
    <div className="w-full max-w-xl">
      <Alert>
        <AlertTitle>Draft saved</AlertTitle>
        <AlertDescription>
          REQ-2026-0420 for A38 Derby Junction Upgrade was saved as a draft at 16:42.
        </AlertDescription>
      </Alert>
    </div>
  );
}

export function TitleOnly() {
  return (
    <div className="w-full max-w-xl space-y-3">
      <Alert>
        <CheckCircle2 className="h-4 w-4" />
        <AlertTitle>Purchase order PO-2026-0391 sent to Aggregate Industries.</AlertTitle>
      </Alert>
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>The supplier email bounced — check the contact address.</AlertTitle>
      </Alert>
    </div>
  );
}
