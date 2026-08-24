import { Checkbox, Label } from "civcon-ui";

export function Basic() {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id="confirm-delivery" />
      <Label htmlFor="confirm-delivery">
        Confirm the full delivery has been received on site
      </Label>
    </div>
  );
}

export function States() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Checkbox id="state-unchecked" />
        <Label htmlFor="state-unchecked">Unchecked — awaiting delivery</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="state-checked" defaultChecked />
        <Label htmlFor="state-checked">Checked — goods received</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="state-disabled" disabled />
        <Label htmlFor="state-disabled">Disabled — order not yet issued</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="state-checked-disabled" defaultChecked disabled />
        <Label htmlFor="state-checked-disabled">
          Checked and disabled — invoice already matched
        </Label>
      </div>
    </div>
  );
}

export function CheckboxGroup() {
  return (
    <div className="w-80 space-y-3">
      <p className="text-sm font-medium">Notify on approval</p>
      <div className="flex items-center gap-2">
        <Checkbox id="role-fc" defaultChecked />
        <Label htmlFor="role-fc">Financial Controller</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="role-contracts" defaultChecked />
        <Label htmlFor="role-contracts">Contracts Manager</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="role-site" />
        <Label htmlFor="role-site">Site Manager</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="role-admin" />
        <Label htmlFor="role-admin">Administrator</Label>
      </div>
    </div>
  );
}

export function WithDescription() {
  return (
    <div className="w-96 flex items-start gap-3 rounded-lg border p-4">
      <Checkbox id="emergency-confirm" defaultChecked className="mt-1" />
      <div className="space-y-1.5">
        <Label htmlFor="emergency-confirm">
          Emergency breakdown — bypass Contracts Manager approval
        </Label>
        <p className="text-sm text-muted-foreground">
          I confirm this plant is down and requires immediate repair to prevent
          a site stoppage. The order will route straight to Finance.
        </p>
      </div>
    </div>
  );
}
