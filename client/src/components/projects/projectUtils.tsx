import { format } from "date-fns";
import { cn, parseDateOnly } from "@/lib/utils";

export function statusBadgeClass(status: string) {
  switch (status.toLowerCase()) {
    case "active":
      return "badge-soft-success";
    case "completed":
      return "badge-soft-info";
    case "on hold":
      return "badge-soft-warning";
    case "in progress":
      return "badge-soft-accent";
    default:
      return "badge-soft-neutral";
  }
}

/** Solid dot colour matching statusBadgeClass, for list rows. */
export function statusDotClass(status: string) {
  switch (status.toLowerCase()) {
    case "active":
      return "bg-success";
    case "completed":
      return "bg-primary";
    case "on hold":
      return "bg-warning";
    case "in progress":
      return "bg-[hsl(var(--brand-accent))]";
    default:
      return "bg-muted-foreground";
  }
}

/** One date format for the whole projects area, e.g. "12 Mar 2026". */
export function formatProjectDate(value: string | null | undefined, fallback = "Not set") {
  const date = parseDateOnly(value);
  return date ? format(date, "d MMM yyyy") : fallback;
}

/** The single status tag used in the list and the detail panel. */
export function ProjectStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
        statusBadgeClass(status),
        className,
      )}
    >
      {status}
    </span>
  );
}
