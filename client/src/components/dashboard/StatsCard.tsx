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
        "bg-card border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]",
        "hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] transition-shadow duration-200",
        "overflow-hidden",
        className
      )}
      style={{ borderRadius: '12px' }}
    >
      <CardContent className="p-3 sm:p-4 md:p-5">
        <div className="flex items-start justify-between">
          {/* Icon on the left with subtle background */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div 
              className={cn(
                "w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center flex-shrink-0",
                "bg-muted"
              )}
            >
              <Icon className={cn("w-4 h-4 sm:w-5 sm:h-5", getTrendColor())} />
            </div>
            
            <div className="space-y-0.5 sm:space-y-1 min-w-0 flex-1">
              {/* Card header - fluid text */}
              <p className="text-xs sm:text-sm font-medium text-muted-foreground leading-tight">{title}</p>
              
              {/* Metric number - fluid typography */}
              <div className="flex items-baseline gap-1 sm:gap-2 flex-wrap">
                <div 
                  className="font-bold text-foreground truncate" 
                  style={{ fontSize: 'clamp(1.125rem, calc(1vw + 0.625rem), 1.625rem)' }}
                  title={String(value)}
                >
                  {value}
                </div>
                
                {/* Trend indicator with arrow and percentage */}
                {trend && trendValue && (
                  <div className={cn("flex items-center gap-1 text-xs sm:text-sm font-medium flex-shrink-0", getTrendColor())}>
                    {trend === 'positive' ? (
                      <TrendingUp className="w-3 h-3 sm:w-4 sm:h-4" />
                    ) : trend === 'negative' ? (
                      <TrendingDown className="w-3 h-3 sm:w-4 sm:h-4" />
                    ) : null}
                    <span>{trendValue}</span>
                  </div>
                )}
              </div>
              
              {/* Descriptive text - fluid */}
              {description && (
                <p className="text-[11px] sm:text-xs md:text-[13px] leading-tight text-muted-foreground">{description}</p>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
