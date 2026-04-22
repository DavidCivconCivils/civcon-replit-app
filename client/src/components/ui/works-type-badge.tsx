import { cn } from "@/lib/utils";

interface WorksTypeBadgeProps {
  worksType: string | null | undefined;
  className?: string;
}

export function WorksTypeBadge({ worksType, className }: WorksTypeBadgeProps) {
  if (!worksType) return (
    <span className={cn(
      "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
      "bg-gray-50 text-gray-500 border-gray-200",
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
        "bg-slate-100 text-slate-700 border-slate-200",
        className
      )}>
        Normal Works
      </span>
    );
  }

  return (
    <span className={cn(
      "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
      "bg-gray-50 text-gray-500 border-gray-200",
      className
    )}>
      N/A
    </span>
  );
}
