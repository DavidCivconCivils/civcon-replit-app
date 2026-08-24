import * as React from "react";
import { BasicDropdown, Label } from "civcon-ui";

const DEPOTS = [
  { value: "thetford", label: "Thetford Depot" },
  { value: "kings-lynn", label: "Kings Lynn Depot" },
  { value: "wymondham", label: "Wymondham Yard" },
  { value: "site", label: "Deliver direct to site" },
];

const UNITS = [
  { value: "each", label: "Each" },
  { value: "ton", label: "Ton" },
  { value: "cubic-meter", label: "Cubic Meter" },
  { value: "linear-meter", label: "Linear Meter" },
  { value: "pack", label: "Pack" },
];

export function DepotSelect() {
  const [depot, setDepot] = React.useState("thetford");
  return (
    <div className="w-80 space-y-1.5">
      <Label htmlFor="depot">Delivery depot</Label>
      <BasicDropdown
        options={DEPOTS}
        value={depot}
        onChange={setDepot}
        width="w-full"
      />
    </div>
  );
}

export function UnitOfMeasure() {
  const [unit, setUnit] = React.useState("");
  return (
    <div className="w-64 space-y-1.5">
      <Label htmlFor="unit">Unit</Label>
      <BasicDropdown
        options={UNITS}
        value={unit}
        onChange={setUnit}
        placeholder="Select a unit"
        width="w-full"
      />
    </div>
  );
}

export function LockedProject() {
  return (
    <div className="w-80 space-y-1.5">
      <Label htmlFor="project">Project</Label>
      <BasicDropdown
        options={[{ value: "c-2291", label: "A47 Blofield Bypass (C-2291)" }]}
        value="c-2291"
        onChange={() => {}}
        disabled
        width="w-full"
      />
      <p className="text-sm text-muted-foreground">
        Locked — this requisition is already approved.
      </p>
    </div>
  );
}
