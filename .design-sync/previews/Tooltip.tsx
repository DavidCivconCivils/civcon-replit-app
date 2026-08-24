import {
  Button,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "civcon-ui";
import { Download, Send } from "lucide-react";

export function Basic() {
  return (
    <Tooltip open>
      <TooltipTrigger asChild>
        <Button variant="outline">Send to supplier</Button>
      </TooltipTrigger>
      <TooltipContent>Emails the PDF and marks the order issued</TooltipContent>
    </Tooltip>
  );
}

export function IconAction() {
  return (
    <Tooltip open>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon">
          <Download className="h-4 w-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">Download PO-1187 as PDF</TooltipContent>
    </Tooltip>
  );
}

export function SideRight() {
  return (
    <Tooltip open>
      <TooltipTrigger asChild>
        <Button size="sm">
          <Send className="mr-2 h-4 w-4" />
          Issue PO
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right">
        Requires Financial Controller approval
      </TooltipContent>
    </Tooltip>
  );
}

export function LongCopy() {
  return (
    <Tooltip open>
      <TooltipTrigger asChild>
        <Button variant="outline" size="sm">
          Net total
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs">
        The total cost excluding VAT. Calculated automatically from every line
        item on the requisition.
      </TooltipContent>
    </Tooltip>
  );
}
