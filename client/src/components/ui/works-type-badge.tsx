import { cn } from "@/lib/utils";

interface WorksTypeBadgeProps {
  worksType: string | null | undefined;
  className?: string;
}

export function WorksTypeBadge({ worksType, className }: WorksTypeBadgeProps) {
  if (!worksType) return (
    <span className={cn(
      "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
      "bg-muted text-muted-foreground border-border",
      className
    )}>
      N/A
    </span>
  );

  if (worksType === "ce") {
    return (
      <span className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
        "bg-orange-100 text-orange-700 border-orange-200",
        className
      )}>
        CE
      </span>
    );
  }

  if (worksType === "normal_works") {
    return (
      <span className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
        "bg-muted text-foreground border-border",
        className
      )}>
        Normal Works
      </span>
    );
  }

  return (
    <span className={cn(
      "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
      "bg-muted text-muted-foreground border-border",
      className
    )}>
      N/A
    </span>
  );
}
