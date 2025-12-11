import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { LucideIcon, TrendingUp, TrendingDown } from "lucide-react";

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  description?: string;
  trend?: "positive" | "negative" | "warning";
  trendValue?: string;
  className?: string;
}

export function StatsCard({
  title,
  value,
  icon: Icon,
  description,
  trend,
  trendValue,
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

  return (
    <Card 
      className={cn(
        "bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]",
        "hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] transition-shadow duration-200",
        className
      )}
      style={{ borderRadius: '12px' }}
    >
      <CardContent className="p-6">
        <div className="flex items-start justify-between">
          {/* Icon on the left with subtle background */}
          <div className="flex items-center gap-4">
            <div 
              className={cn(
                "w-12 h-12 rounded-full flex items-center justify-center",
                "bg-gray-50"
              )}
            >
              <Icon className={cn("w-6 h-6", getTrendColor())} />
            </div>
            
            <div className="space-y-1">
              {/* Card header - 14px medium gray */}
              <p className="text-sm font-medium text-gray-500">{title}</p>
              
              {/* Metric number - fluid 28px to 36px */}
              <div className="flex items-baseline gap-2">
                <div className="font-bold text-gray-900" style={{ fontSize: 'clamp(1.5rem, calc(3vw + 0.5rem), 2.25rem)' }}>{value}</div>
                
                {/* Trend indicator with arrow and percentage */}
                {trend && trendValue && (
                  <div className={cn("flex items-center gap-1 text-sm font-medium", getTrendColor())}>
                    {trend === 'positive' ? (
                      <TrendingUp className="w-4 h-4" />
                    ) : trend === 'negative' ? (
                      <TrendingDown className="w-4 h-4" />
                    ) : null}
                    <span>{trendValue}</span>
                  </div>
                )}
              </div>
              
              {/* Descriptive text - 13px regular gray */}
              {description && (
                <p className="text-[13px] text-gray-400">{description}</p>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
