import { cn } from "@/lib/utils";

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  iconBackgroundColor: string;
  className?: string;
}

export default function StatsCard({
  title,
  value,
  icon,
  iconBackgroundColor,
  className,
}: StatsCardProps) {
  return (
    <div className={cn("bg-white rounded-lg shadow p-3 sm:p-4", className)}>
      <div className="flex items-center justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-xs sm:text-sm text-neutral-textLight truncate">{title}</p>
          <p className="text-xl sm:text-2xl font-semibold">{value}</p>
        </div>
        <div className={cn("p-1.5 sm:p-2 rounded-full text-white flex-shrink-0", iconBackgroundColor)}>
          {icon}
        </div>
      </div>
    </div>
  );
}
