import { HelpCircle } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface HelpTooltipProps {
  content: string;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
}

export function HelpTooltip({ content, className = "", side = "top" }: HelpTooltipProps) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <HelpCircle 
            className={`h-4 w-4 text-muted-foreground hover:text-foreground cursor-help ${className}`}
          />
        </TooltipTrigger>
        <TooltipContent side={side} className="max-w-xs">
          <p className="text-sm">{content}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// Procurement-specific help content
export const HELP_CONTENT = {
  // Requisition status explanations
  requisitionStatuses: {
    draft: "A requisition that hasn't been submitted for approval yet. You can still edit and modify it.",
    pending: "The requisition has been submitted and is awaiting approval from finance or management.",
    contracts_approved: "Approved by the Contracts Manager and awaiting Financial Controller review.",
    financial_controller_approved: "Approved by the Financial Controller, with an allocation note for the finance team. Ready for final finance approval and PO creation.",
    approved: "The requisition has been approved and can be converted to a purchase order.",
    rejected: "The requisition was not approved. Check the rejection reason and create a new one if needed.",
    cancelled: "The requisition was cancelled and will not be processed further."
  },

  // Purchase Order status explanations
  purchaseOrderStatuses: {
    draft: "A purchase order that hasn't been issued to the supplier yet. You can still make changes.",
    issued: "The purchase order has been sent to the supplier and is awaiting confirmation.",
    confirmed: "The supplier has confirmed the order and will fulfill it as specified.",
    delivered: "The goods or services have been delivered and received.",
    completed: "The order is fully complete including payment and any follow-up.",
    cancelled: "The purchase order was cancelled and will not be fulfilled.",
    on_hold: "The order is temporarily on hold pending resolution of issues."
  },

  // Process explanations
  processes: {
    requisitionFlow: "Requisitions follow this process: Submitted (Pending) → Contracts Manager approval → Financial Controller approval (with a note for Finance) → Finance raises the PO with its number (Processed). Any approver can reject an open requisition.",
    purchaseOrderFlow: "Purchase orders follow: Draft → Issue to Supplier → Confirmed → Delivered → Completed",
    approvalWorkflow: "Only users with Finance or Admin roles can approve requisitions and create purchase orders.",
    deliveryMethod: "Choose how items will be delivered: to site, to office, collected by your team, or Issue of PO only (no delivery)."
  },

  // Field explanations
  fields: {
    contractNumber: "The unique identifier for the project contract. This helps track expenses against specific jobs.",
    deliveryDate: "When you need the items delivered. Allow enough time for supplier processing and delivery.",
    deliveryMethod: "How the items will be delivered to you. Choose Issue of PO when only a purchase order is needed, with no delivery.",
    poNumber: "A unique purchase order number that suppliers use to reference this order.",
    totalAmount: "The total cost (net amount). This is calculated automatically from all items.",
    supplierContact: "The supplier's contact information for questions about delivery or quality."
  },

  // Role explanations
  roles: {
    requester: "Can create and submit requisitions for their assigned projects.",
    finance: "Can approve requisitions, create purchase orders, and view all financial data.",
    admin: "Has full access to all features including user management and system settings."
  }
};