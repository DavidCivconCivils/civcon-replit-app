
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  description?: string;
  trend?: "positive" | "negative" | "warning";
  className?: string;
}

export function StatsCard({
  title,
  value,
  icon: Icon,
  description,
  trend,
  className,
}: StatsCardProps) {
  const getTrendColor = () => {
    switch (trend) {
      case 'positive':
        return 'text-green-600';
      case 'negative':
        return 'text-red-600';
      case 'warning':
        return 'text-orange-600';
      default:
        return 'text-blue-600';
    }
  };

  const getTrendBgColor = () => {
    switch (trend) {
      case 'positive':
        return 'bg-green-50 border-green-200';
      case 'negative':
        return 'bg-red-50 border-red-200';
      case 'warning':
        return 'bg-orange-50 border-orange-200';
      default:
        return 'bg-blue-50 border-blue-200';
    }
  };

  return (
    <Card 
      className={cn("status-card-compact border-l-4 card-hover", getTrendBgColor(), className)}
      hover={true}
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 sm:pb-3">
        <CardTitle className="text-responsive-xs font-medium truncate pr-2">{title}</CardTitle>
        <div className={cn("p-1.5 sm:p-2 rounded-lg bg-white/80 flex-shrink-0 interactive-scale", getTrendColor())}>
          <Icon className="icon-responsive-sm" />
        </div>
      </CardHeader>
      <CardContent className="spacing-responsive-sm pt-0">
        <div className="text-responsive-xl font-bold mb-1 sm:mb-2 truncate">{value}</div>
        {description && (
          <p className="text-responsive-xs text-muted-foreground line-clamp-2">{description}</p>
        )}
      </CardContent>
    </Card>
  );
}
