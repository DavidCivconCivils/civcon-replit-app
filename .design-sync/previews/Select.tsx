import {
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "civcon-ui";

export function Basic() {
  return (
    <div className="w-80">
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="All statuses" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          <SelectItem value="issued">Issued</SelectItem>
          <SelectItem value="received">Received</SelectItem>
          <SelectItem value="completed">Completed</SelectItem>
          <SelectItem value="cancelled">Cancelled</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function WithLabelAndValue() {
  return (
    <div className="w-80 space-y-1.5">
      <Label htmlFor="supplier-select">Supplier</Label>
      <Select defaultValue="hanson">
        <SelectTrigger id="supplier-select">
          <SelectValue placeholder="All suppliers" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="hanson">Hanson Aggregates Ltd</SelectItem>
          <SelectItem value="jewson">Jewson Civils</SelectItem>
          <SelectItem value="travis">Travis Perkins</SelectItem>
          <SelectItem value="speedy">Speedy Hire</SelectItem>
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        Only suppliers with current insurance are listed.
      </p>
    </div>
  );
}

export function Grouped() {
  return (
    <div className="w-80 space-y-1.5">
      <Label htmlFor="project-select">Project</Label>
      <Select defaultValue="ravenswood">
        <SelectTrigger id="project-select">
          <SelectValue placeholder="All projects" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Live contracts</SelectLabel>
            <SelectItem value="ravenswood">
              Ravenswood Viaduct — CIV-2024-0416
            </SelectItem>
            <SelectItem value="calder">Calder Bridge Deck — CIV-2024-0388</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectGroup>
            <SelectLabel>Completed</SelectLabel>
            <SelectItem value="thornbury">
              Thornbury Culvert — CIV-2023-0271
            </SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}

export function FilterRow() {
  return (
    <div className="grid grid-cols-2 gap-4 w-96">
      <div className="space-y-1.5">
        <Label htmlFor="filter-status">Status</Label>
        <Select defaultValue="issued">
          <SelectTrigger id="filter-status">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="issued">Issued</SelectItem>
            <SelectItem value="received">Received</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filter-depot">Depot</Label>
        <Select>
          <SelectTrigger id="filter-depot">
            <SelectValue placeholder="All depots" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="depot-1">Depot 1 — Leeds</SelectItem>
            <SelectItem value="depot-3">Depot 3 — Wakefield</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function Disabled() {
  return (
    <div className="w-80 space-y-1.5">
      <Label htmlFor="qb-account">QuickBooks nominal account</Label>
      <Select defaultValue="5010" disabled>
        <SelectTrigger id="qb-account">
          <SelectValue placeholder="Select an account" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="5010">5010 — Materials purchased</SelectItem>
          <SelectItem value="5020">5020 — Plant hire</SelectItem>
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        Locked while the QuickBooks connection is unavailable.
      </p>
    </div>
  );
}
