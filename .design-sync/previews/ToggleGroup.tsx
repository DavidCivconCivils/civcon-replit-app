import { ToggleGroup, ToggleGroupItem } from "civcon-ui";
import {
  CalendarDays,
  HardHat,
  LayoutGrid,
  List,
  PoundSterling,
  Table as TableIcon,
  Truck,
  Wrench,
} from "lucide-react";

export function SingleSelect() {
  return (
    <ToggleGroup type="single" defaultValue="table" aria-label="Requisition view">
      <ToggleGroupItem value="table" aria-label="Table view">
        <TableIcon />
        Table
      </ToggleGroupItem>
      <ToggleGroupItem value="board" aria-label="Board view">
        <LayoutGrid />
        Board
      </ToggleGroupItem>
      <ToggleGroupItem value="calendar" aria-label="Calendar view">
        <CalendarDays />
        Calendar
      </ToggleGroupItem>
      <ToggleGroupItem value="list" aria-label="List view">
        <List />
        List
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

export function MultiSelect() {
  return (
    <ToggleGroup
      type="multiple"
      variant="outline"
      defaultValue={["plant", "materials"]}
      aria-label="Filter by works type"
    >
      <ToggleGroupItem value="plant" aria-label="Plant hire">
        <Truck />
        Plant hire
      </ToggleGroupItem>
      <ToggleGroupItem value="materials" aria-label="Materials">
        <PoundSterling />
        Materials
      </ToggleGroupItem>
      <ToggleGroupItem value="labour" aria-label="Labour">
        <HardHat />
        Labour
      </ToggleGroupItem>
      <ToggleGroupItem value="subcontract" aria-label="Subcontract">
        <Wrench />
        Subcontract
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

export function Variants() {
  return (
    <div className="space-y-4">
      <ToggleGroup type="single" defaultValue="week" aria-label="Delivery window (default)">
        <ToggleGroupItem value="week">This week</ToggleGroupItem>
        <ToggleGroupItem value="month">This month</ToggleGroupItem>
        <ToggleGroupItem value="quarter">This quarter</ToggleGroupItem>
      </ToggleGroup>
      <ToggleGroup
        type="single"
        variant="outline"
        defaultValue="week"
        aria-label="Delivery window (outline)"
      >
        <ToggleGroupItem value="week">This week</ToggleGroupItem>
        <ToggleGroupItem value="month">This month</ToggleGroupItem>
        <ToggleGroupItem value="quarter">This quarter</ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}

export function Sizes() {
  return (
    <div className="space-y-4">
      <ToggleGroup type="single" variant="outline" size="sm" defaultValue="depot3" aria-label="Depot (small)">
        <ToggleGroupItem value="depot1">Depot 1</ToggleGroupItem>
        <ToggleGroupItem value="depot2">Depot 2</ToggleGroupItem>
        <ToggleGroupItem value="depot3">Depot 3</ToggleGroupItem>
      </ToggleGroup>
      <ToggleGroup type="single" variant="outline" defaultValue="depot3" aria-label="Depot (default)">
        <ToggleGroupItem value="depot1">Depot 1</ToggleGroupItem>
        <ToggleGroupItem value="depot2">Depot 2</ToggleGroupItem>
        <ToggleGroupItem value="depot3">Depot 3</ToggleGroupItem>
      </ToggleGroup>
      <ToggleGroup type="single" variant="outline" size="lg" defaultValue="depot3" aria-label="Depot (large)">
        <ToggleGroupItem value="depot1">Depot 1</ToggleGroupItem>
        <ToggleGroupItem value="depot2">Depot 2</ToggleGroupItem>
        <ToggleGroupItem value="depot3">Depot 3</ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}

export function WithDisabledItem() {
  return (
    <ToggleGroup type="single" variant="outline" defaultValue="draft" aria-label="Order stage">
      <ToggleGroupItem value="draft">Draft</ToggleGroupItem>
      <ToggleGroupItem value="pending">Pending FC</ToggleGroupItem>
      <ToggleGroupItem value="issued" disabled>
        Issued
      </ToggleGroupItem>
      <ToggleGroupItem value="invoiced" disabled>
        Invoiced
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
