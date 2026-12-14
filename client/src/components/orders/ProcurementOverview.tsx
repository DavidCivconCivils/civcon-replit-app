import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";

export function ProcurementOverview() {
  return (
    <div className="surface-soft-info border border-primary/25 rounded-lg p-3 sm:p-4">
      <div className="flex items-start gap-2">
        <div className="flex-shrink-0">
          <HelpTooltip content={HELP_CONTENT.processes.approvalWorkflow} side="right" />
        </div>
        <div>
          <h3 className="text-xs sm:text-sm font-medium text-primary mb-1">Procurement Process Overview</h3>
          <p className="text-xs sm:text-sm text-foreground/80">{HELP_CONTENT.processes.requisitionFlow}</p>
        </div>
      </div>
    </div>
  );
}
