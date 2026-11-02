import { ageLevel, daysWaiting, waitingLabel } from "@shared/outstanding";
import { cn } from "@/lib/utils";

export const AGE_CLASSES = {
  ok: "bg-muted text-muted-foreground",
  amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  red: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
} as const;

/** How long something has been waiting, coloured amber/red when it's getting old. */
export function AgeBadge({ since, prefix, className }: { since: string | null | undefined; prefix?: string; className?: string }) {
  if (!since) return null;
  const days = daysWaiting(since);
  const level = ageLevel(days);
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", AGE_CLASSES[level], className)} title={`Waiting ${waitingLabel(days)}`}>
      {prefix ? `${prefix} ` : ""}{waitingLabel(days)}
    </span>
  );
}
