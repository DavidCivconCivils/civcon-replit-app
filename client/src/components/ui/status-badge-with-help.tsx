import { StatusBadge } from "@/components/ui/status-badge";
import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";

interface StatusBadgeWithHelpProps {
  status: string;
  type: 'requisition' | 'purchase_order';
  className?: string;
}

export function StatusBadgeWithHelp({ status, type, className }: StatusBadgeWithHelpProps) {
  const getHelpContent = () => {
    if (type === 'requisition') {
      return HELP_CONTENT.requisitionStatuses[status as keyof typeof HELP_CONTENT.requisitionStatuses] || 
             `Status: ${status}`;
    } else {
      return HELP_CONTENT.purchaseOrderStatuses[status as keyof typeof HELP_CONTENT.purchaseOrderStatuses] || 
             `Status: ${status}`;
    }
  };

  return (
    <div className="flex items-center gap-2">
      <StatusBadge status={status} className={className} />
      <HelpTooltip 
        content={getHelpContent()}
        side="top"
        className="h-3 w-3"
      />
    </div>
  );
}