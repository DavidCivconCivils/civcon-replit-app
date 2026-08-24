import { Label, Slider } from "civcon-ui";

export function Basic() {
  return (
    <div className="w-80">
      <Slider defaultValue={[65]} max={100} step={1} />
    </div>
  );
}

export function WithLabel() {
  return (
    <div className="w-80 space-y-3">
      <div className="flex items-center justify-between">
        <Label htmlFor="progress-groundworks">Groundworks progress</Label>
        <span className="text-sm text-muted-foreground">72%</span>
      </div>
      <Slider
        id="progress-groundworks"
        defaultValue={[72]}
        max={100}
        step={5}
      />
      <p className="text-xs text-muted-foreground">
        Drives the valuation percentage on the Ravenswood Viaduct package.
      </p>
    </div>
  );
}

export function ValueThreshold() {
  return (
    <div className="w-80 space-y-3">
      <div className="flex items-center justify-between">
        <Label htmlFor="approval-threshold">Auto-approval threshold</Label>
        <span className="text-sm text-muted-foreground">£18,000</span>
      </div>
      <Slider
        id="approval-threshold"
        defaultValue={[18000]}
        min={0}
        max={50000}
        step={500}
      />
      <p className="text-xs text-muted-foreground">
        Requisitions below this value skip Contracts Manager approval.
      </p>
    </div>
  );
}

export function Steps() {
  return (
    <div className="w-80 space-y-6">
      <div className="space-y-3">
        <Label htmlFor="lead-time">Lead time tolerance — 4 days</Label>
        <Slider id="lead-time" defaultValue={[4]} min={0} max={14} step={1} />
      </div>
      <div className="space-y-3">
        <Label htmlFor="retention">Retention — 5%</Label>
        <Slider id="retention" defaultValue={[5]} min={0} max={10} step={2.5} />
      </div>
    </div>
  );
}

export function Disabled() {
  return (
    <div className="w-80 space-y-3">
      <Label htmlFor="spend-locked">Committed spend (locked once issued)</Label>
      <Slider id="spend-locked" defaultValue={[40]} max={100} step={1} disabled />
    </div>
  );
}
