import { needByBadge } from "@shared/neededBy";
import { cn } from "@/lib/utils";
import { AGE_CLASSES } from "./AgeBadge";

const CLASSES = { overdue: AGE_CLASSES.red, soon: AGE_CLASSES.amber, ok: AGE_CLASSES.ok } as const;

/** When an order is needed by: red once the date has passed, amber when it is close. */
export function NeededByBadge({ deliveryDate, className }: { deliveryDate: string | null | undefined; className?: string }) {
  const badge = needByBadge(deliveryDate);
  if (!badge) return null;
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", CLASSES[badge.level], className)}>
      {badge.label}
    </span>
  );
}
