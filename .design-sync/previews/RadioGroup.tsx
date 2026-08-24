import { Label, RadioGroup, RadioGroupItem } from "civcon-ui";

export function Basic() {
  return (
    <RadioGroup defaultValue="supplier">
      <div className="flex items-center gap-2">
        <RadioGroupItem value="supplier" id="req-supplier" />
        <Label htmlFor="req-supplier">Supplier requisition</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="subcontractor" id="req-subcontractor" />
        <Label htmlFor="req-subcontractor">Subcontractor requisition</Label>
      </div>
    </RadioGroup>
  );
}

export function WithDescriptions() {
  return (
    <div className="w-96 space-y-3">
      <p className="text-sm font-medium">Delivery method</p>
      <RadioGroup defaultValue="site" className="gap-3">
        <div className="flex items-start gap-3">
          <RadioGroupItem value="site" id="deliver-site" className="mt-1" />
          <div className="space-y-1.5">
            <Label htmlFor="deliver-site">Deliver to site</Label>
            <p className="text-sm text-muted-foreground">
              Ravenswood Viaduct south compound, HIAB offload required.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <RadioGroupItem value="depot" id="deliver-depot" className="mt-1" />
          <div className="space-y-1.5">
            <Label htmlFor="deliver-depot">Deliver to depot</Label>
            <p className="text-sm text-muted-foreground">
              Depot 3, Wakefield — held for onward transfer by the site team.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <RadioGroupItem value="collection" id="deliver-collection" className="mt-1" />
          <div className="space-y-1.5">
            <Label htmlFor="deliver-collection">Collection</Label>
            <p className="text-sm text-muted-foreground">
              Collected from the supplier by the site team.
            </p>
          </div>
        </div>
      </RadioGroup>
    </div>
  );
}

export function Horizontal() {
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Order priority</p>
      <RadioGroup defaultValue="standard" className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <RadioGroupItem value="standard" id="priority-standard" />
          <Label htmlFor="priority-standard">Standard</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem value="urgent" id="priority-urgent" />
          <Label htmlFor="priority-urgent">Urgent</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem value="emergency" id="priority-emergency" />
          <Label htmlFor="priority-emergency">Emergency</Label>
        </div>
      </RadioGroup>
    </div>
  );
}

export function Disabled() {
  return (
    <RadioGroup defaultValue="net30" disabled>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="net30" id="terms-net30" />
        <Label htmlFor="terms-net30">30 days end of month</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="net60" id="terms-net60" />
        <Label htmlFor="terms-net60">60 days end of month</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="proforma" id="terms-proforma" />
        <Label htmlFor="terms-proforma">Pro forma — payment in advance</Label>
      </div>
    </RadioGroup>
  );
}
