import { Checkbox, Input, Label, Textarea } from "civcon-ui";

export function Basic() {
  return (
    <div className="w-80 space-y-1.5">
      <Label htmlFor="project-name">Project name</Label>
      <Input id="project-name" defaultValue="Ravenswood Viaduct" />
    </div>
  );
}

export function Required() {
  return (
    <div className="w-80 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="supplier">
          Supplier <span className="text-red-500">*</span>
        </Label>
        <Input id="supplier" defaultValue="Hanson Aggregates Ltd" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="scope">
          Scope of works <span className="text-red-500">*</span>
        </Label>
        <Textarea id="scope" placeholder="Describe the works being requisitioned" />
      </div>
    </div>
  );
}

export function WithControl() {
  return (
    <div className="w-80 flex items-center gap-2">
      <Checkbox id="notify-site" defaultChecked />
      <Label htmlFor="notify-site">
        Email the site manager when the order is issued
      </Label>
    </div>
  );
}

export function PeerDisabled() {
  return (
    <div className="w-80 space-y-4">
      <div className="flex items-center gap-2">
        <Checkbox id="peer-enabled" className="peer" defaultChecked />
        <Label htmlFor="peer-enabled">
          Collection from depot — available on this project
        </Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="peer-disabled" className="peer" disabled />
        <Label htmlFor="peer-disabled">
          Collection from depot — unavailable on this project
        </Label>
      </div>
    </div>
  );
}
