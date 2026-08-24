import {
  Badge,
  Button,
  Input,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
} from "civcon-ui";
import { Info } from "lucide-react";

export function BudgetBreakdown() {
  return (
    <Popover open>
      <PopoverTrigger asChild>
        <Button variant="outline">
          <Info className="mr-2 h-4 w-4" />
          Budget remaining
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <div className="space-y-3">
          <div>
            <p className="font-semibold text-foreground">Cost code 4120</p>
            <p className="text-sm text-muted-foreground">
              A47 Blofield Bypass — Sub-base materials
            </p>
          </div>
          <Separator />
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Allocated</dt>
              <dd className="font-medium text-foreground">£180,000.00</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Committed</dt>
              <dd className="font-medium text-foreground">£142,318.40</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Remaining</dt>
              <dd className="font-medium text-foreground">£37,681.60</dd>
            </div>
          </dl>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function SupplierContact() {
  return (
    <Popover open>
      <PopoverTrigger asChild>
        <Button variant="outline">Hanson Aggregates Ltd</Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-foreground">Hanson Aggregates</p>
            <Badge variant="secondary">Approved</Badge>
          </div>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-muted-foreground">Accounts contact</dt>
              <dd className="font-medium text-foreground">Priya Raman</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium text-foreground">
                accounts@hanson.example
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Payment terms</dt>
              <dd className="font-medium text-foreground">30 days net</dd>
            </div>
          </dl>
          <Button className="w-full">View supplier</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function EditLineItem() {
  return (
    <Popover open>
      <PopoverTrigger asChild>
        <Button variant="outline">Edit quantity</Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="font-medium leading-none text-foreground">
              Type 1 MOT sub-base
            </p>
            <p className="text-sm text-muted-foreground">
              £18.40 per tonne · REQ-0841 line 2
            </p>
          </div>
          <div className="grid grid-cols-3 items-center gap-4">
            <Label htmlFor="line-qty">Quantity</Label>
            <Input id="line-qty" defaultValue="24" className="col-span-2" />
          </div>
          <div className="grid grid-cols-3 items-center gap-4">
            <Label htmlFor="line-unit">Unit</Label>
            <Input id="line-unit" defaultValue="Ton" className="col-span-2" />
          </div>
          <Button className="w-full">Update line</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
