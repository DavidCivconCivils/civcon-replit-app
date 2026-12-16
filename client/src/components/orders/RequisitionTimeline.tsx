import { format } from "date-fns";
import {
  formatWait, rateStage, requisitionTimeline,
  type TimelinePurchaseOrder, type TimelineRequisition,
} from "@shared/turnaround";
import { Pill } from "@/components/settings/cards";

export function RequisitionTimeline({ requisition, order }: { requisition: TimelineRequisition; order: TimelinePurchaseOrder }) {
  return (
    <div className="no-print border-t border-border pt-4 mb-6" data-testid="requisition-timeline">
      <h4 className="text-sm sm:text-base font-medium mb-2">Requisition Timeline</h4>
      <ol className="divide-y divide-border border border-border rounded-md">
        {requisitionTimeline(requisition, order).map(({ stage, label, who, at, tookHours }) => (
          <li key={label} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div>
              <p className="text-sm font-medium text-foreground">{label}</p>
              <p className="text-xs text-muted-foreground">
                {at ? [who, format(at, "dd MMM yyyy, HH:mm")].filter(Boolean).join(" · ") : "Not recorded"}
              </p>
            </div>
            {stage && tookHours !== null && (
              <Pill tone={rateStage(stage, tookHours).tone}>Took {formatWait(tookHours)}</Pill>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
