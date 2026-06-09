import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Inline approval-progress stepper for requisitions.
 *
 * Maps the requisition status string to a 4-gate pipeline:
 *   Submitted → Contracts → Fin. Controller → Finance / PO
 *
 * Pure CSS / markup — no animation, no extra renders.
 */

export type RequisitionStatus =
  | "pending"
  | "contracts_approved"
  | "financial_controller_approved"
  | "approved"
  | "rejected"
  | "cancelled"
  | string;

const STEPS = [
  { key: "submitted", label: "Submitted", shortLabel: "Sub." },
  { key: "contracts", label: "Contracts", shortLabel: "Con." },
  { key: "financial_controller", label: "Fin. Controller", shortLabel: "FC" },
  { key: "finance", label: "Finance / PO", shortLabel: "PO" },
] as const;

/** Number of gates completed for a given status. */
function completedCount(status: RequisitionStatus): number {
  switch (status) {
    case "pending":
      return 1; // submitted done, awaiting contracts
    case "contracts_approved":
      return 2; // awaiting financial controller
    case "financial_controller_approved":
      return 3; // awaiting finance
    case "approved":
      return 4; // fully approved + PO
    default:
      return 1;
  }
}

interface ApprovalStepperProps {
  status: RequisitionStatus;
  className?: string;
  /** Hide the per-step text labels (dots only) — useful in dense list rows. */
  compact?: boolean;
}

export function ApprovalStepper({ status, className, compact = false }: ApprovalStepperProps) {
  const terminated = status === "rejected" || status === "cancelled";
  const done = completedCount(status);
  // The next gate awaiting action (only meaningful while in-flight).
  const currentIndex = done < STEPS.length ? done : -1;

  return (
    <div
      className={cn("w-full", className)}
      role="group"
      aria-label={`Approval progress: ${terminated ? status : `${done} of ${STEPS.length} stages`}`}
    >
      {terminated && (
        <div
          className={cn(
            "mb-2 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium",
            status === "rejected"
              ? "bg-destructive/10 text-destructive"
              : "bg-muted text-muted-foreground",
          )}
        >
          <X className="h-3 w-3" />
          {status === "rejected" ? "Rejected" : "Cancelled"}
        </div>
      )}
      <ol className="flex items-center px-6 sm:px-8">
        {STEPS.map((step, i) => {
          const isComplete = !terminated && i < done;
          const isCurrent = !terminated && i === currentIndex;
          const isLast = i === STEPS.length - 1;
          return (
            <li key={step.key} className={cn("flex items-center", !isLast && "flex-1")}>
              <div className="flex flex-col items-center gap-1">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                    isComplete && "border-primary bg-primary text-primary-foreground",
                    isCurrent && "border-brand-accent bg-brand-accent/10 text-brand-accent ring-2 ring-brand-accent/30",
                    !isComplete && !isCurrent && "border-border bg-muted text-muted-foreground",
                  )}
                >
                  {isComplete ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                {!compact && (
                  <span
                    className={cn(
                      "whitespace-nowrap text-[10px] leading-tight",
                      isCurrent ? "font-semibold text-foreground" : "text-muted-foreground",
                    )}
                  >
                    <span className="hidden sm:inline">{step.label}</span>
                    <span className="sm:hidden">{step.shortLabel}</span>
                  </span>
                )}
              </div>
              {!isLast && (
                <span
                  className={cn(
                    "mx-1 h-0.5 flex-1 rounded-full",
                    i < done && !terminated ? "bg-primary" : "bg-border",
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
