import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "civcon-ui";
import { Download, Mail, MoreVertical, Printer, Truck } from "lucide-react";

export function OrderActions() {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          <MoreVertical className="mr-2 h-4 w-4" />
          Actions
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>PO-1187</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem>
            <Download className="mr-2 h-4 w-4" />
            Download PDF
            <DropdownMenuShortcut>Ctrl D</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem>
            <Mail className="mr-2 h-4 w-4" />
            Resend to supplier
          </DropdownMenuItem>
          <DropdownMenuItem>
            <Printer className="mr-2 h-4 w-4" />
            Print order
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem>
          <Truck className="mr-2 h-4 w-4" />
          Mark delivered
        </DropdownMenuItem>
        <DropdownMenuItem className="text-destructive">
          Cancel order
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function StatusFilter() {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">Status</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Show orders</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked>Draft</DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem checked>Issued</DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem>Delivered</DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem>Cancelled</DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Depot</DropdownMenuLabel>
        <DropdownMenuRadioGroup value="thetford">
          <DropdownMenuRadioItem value="all">All depots</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="thetford">
            Thetford Depot
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="kings-lynn">
            Kings Lynn Depot
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RequisitionMenu() {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">REQ-0912</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Requisition</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem>View details</DropdownMenuItem>
        <DropdownMenuItem>Duplicate requisition</DropdownMenuItem>
        <DropdownMenuSub open>
          <DropdownMenuSubTrigger>Raise purchase order</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem>Raise PO only</DropdownMenuItem>
            <DropdownMenuItem>Raise and send to supplier</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive">
          Reject requisition
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
