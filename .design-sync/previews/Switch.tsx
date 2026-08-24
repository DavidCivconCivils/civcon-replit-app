import { Label, Switch } from "civcon-ui";

export function Basic() {
  return (
    <div className="flex items-center gap-3">
      <Switch id="email-supplier" defaultChecked />
      <Label htmlFor="email-supplier">Email the purchase order to the supplier</Label>
    </div>
  );
}

export function States() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Switch id="switch-off" />
        <Label htmlFor="switch-off">Off — CIS deduction not applied</Label>
      </div>
      <div className="flex items-center gap-3">
        <Switch id="switch-on" defaultChecked />
        <Label htmlFor="switch-on">On — CIS deduction applied</Label>
      </div>
      <div className="flex items-center gap-3">
        <Switch id="switch-off-disabled" disabled />
        <Label htmlFor="switch-off-disabled">Off and disabled — QuickBooks not connected</Label>
      </div>
      <div className="flex items-center gap-3">
        <Switch id="switch-on-disabled" defaultChecked disabled />
        <Label htmlFor="switch-on-disabled">On and disabled — enforced by company policy</Label>
      </div>
    </div>
  );
}

export function SettingsRows() {
  return (
    <div className="w-96 space-y-4">
      <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
        <div className="space-y-1.5">
          <Label htmlFor="notify-approval">Approval notifications</Label>
          <p className="text-sm text-muted-foreground">
            Email the Financial Controller when a requisition needs review.
          </p>
        </div>
        <Switch id="notify-approval" defaultChecked />
      </div>
      <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
        <div className="space-y-1.5">
          <Label htmlFor="notify-compliance">Compliance reminders</Label>
          <p className="text-sm text-muted-foreground">
            Chase suppliers 30 days before insurance or DVSA records expire.
          </p>
        </div>
        <Switch id="notify-compliance" />
      </div>
    </div>
  );
}
