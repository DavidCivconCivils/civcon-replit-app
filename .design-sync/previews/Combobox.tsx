import { Combobox, Label } from "civcon-ui";

const supplierOptions = [
  { value: "1", label: "Hanson Aggregates Ltd" },
  { value: "2", label: "Jewson Civils" },
  { value: "3", label: "Travis Perkins" },
  { value: "4", label: "Speedy Hire" },
  { value: "5", label: "Keyline Civils Specialist" },
];

const projectOptions = [
  { value: "10", label: "Ravenswood Viaduct - CIV-2024-0416" },
  { value: "11", label: "Calder Bridge Deck - CIV-2024-0388" },
  { value: "12", label: "Thornbury Culvert - CIV-2023-0271" },
];

export function Basic() {
  return (
    <Combobox
      options={supplierOptions}
      value=""
      onChange={() => {}}
      placeholder="Search suppliers..."
      emptyText="No suppliers found"
      width="w-80"
    />
  );
}

export function Selected() {
  return (
    <div className="w-80 space-y-1.5">
      <Label className="block">Project</Label>
      <Combobox
        options={projectOptions}
        value="10"
        onChange={() => {}}
        placeholder="Search projects..."
        emptyText="No projects found"
        width="w-80"
      />
      <p className="text-xs text-muted-foreground">
        The requisition inherits the project's delivery address and depot.
      </p>
    </div>
  );
}

export function Widths() {
  return (
    <div className="w-96 space-y-4">
      <div className="space-y-1.5">
        <Label className="block">Unit of measure</Label>
        <Combobox
          options={[
            { value: "ea", label: "Each" },
            { value: "m3", label: "Cubic metre" },
            { value: "t", label: "Tonne" },
            { value: "day", label: "Day (hire)" },
          ]}
          value="m3"
          onChange={() => {}}
          placeholder="Select a unit"
          emptyText="No units found"
          width="w-48"
        />
      </div>
      <div className="space-y-1.5">
        <Label className="block">Line item</Label>
        <Combobox
          options={[
            { value: "c40", label: "C40 ready-mix concrete" },
            { value: "rebar", label: "B500B rebar, 16mm" },
            { value: "type1", label: "Type 1 MOT sub-base" },
          ]}
          value="c40"
          onChange={() => {}}
          placeholder="Search items..."
          emptyText="No items found"
          showAddNew
          width="w-full"
        />
      </div>
    </div>
  );
}

export function Disabled() {
  return (
    <div className="w-80 space-y-1.5">
      <Label className="block">QuickBooks project reference</Label>
      <Combobox
        options={[]}
        value=""
        onChange={() => {}}
        placeholder="Unavailable — couldn't reach QuickBooks"
        emptyText="No matching QuickBooks project"
        width="w-80"
        disabled
      />
      <p className="text-xs text-destructive">
        Couldn't load projects from QuickBooks. Check the connection in Settings.
      </p>
    </div>
  );
}
