import { StatusBadge } from "@/components/ui/status-badge";
import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";
export function StatusBadgeWithHelp({ status, type, className }) {
    const getHelpContent = () => {
        if (type === 'requisition') {
            return HELP_CONTENT.requisitionStatuses[status] ||
                `Status: ${status}`;
        }
        else {
            return HELP_CONTENT.purchaseOrderStatuses[status] ||
                `Status: ${status}`;
        }
    };
    return (<div className="flex items-center gap-2">
      <StatusBadge status={status} className={className}/>
      <HelpTooltip content={getHelpContent()} side="top" className="h-3 w-3"/>
    </div>);
}
