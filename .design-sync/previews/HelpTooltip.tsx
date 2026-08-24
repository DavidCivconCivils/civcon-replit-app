import { HELP_CONTENT, HelpTooltip, Input, Label } from "civcon-ui";

export function FieldLabel() {
  return (
    <div className="w-80 space-y-1.5">
      <div className="flex items-center gap-2">
        <Label htmlFor="contract-number">Contract number</Label>
        <HelpTooltip content={HELP_CONTENT.fields.contractNumber} />
      </div>
      <Input id="contract-number" defaultValue="CIV-2026-0417" />
    </div>
  );
}

export function SectionHeading() {
  return (
    <div className="flex items-center gap-2">
      <h3 className="text-base font-semibold">Purchase orders</h3>
      <HelpTooltip content={HELP_CONTENT.processes.purchaseOrderFlow} />
    </div>
  );
}

export function InlineWithValue() {
  return (
    <div className="flex w-80 items-center justify-between rounded-lg border bg-card px-4 py-3">
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Net total</span>
        <HelpTooltip content={HELP_CONTENT.fields.totalAmount} side="right" />
      </div>
      <span className="text-sm font-medium">£4,280.00</span>
    </div>
  );
}
