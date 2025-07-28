import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Clock, CheckCircle } from "lucide-react";
import type { OrderPerformanceMetrics } from "@/lib/orderPerformance";

interface PerformanceBadgeProps {
  performance: OrderPerformanceMetrics;
  showIcon?: boolean;
  className?: string;
}

export function PerformanceBadge({ 
  performance, 
  showIcon = true,
  className 
}: PerformanceBadgeProps) {
  const isLastMinute = performance.performanceStatus === 'last-minute';
  
  return (
    <Badge
      variant={isLastMinute ? "destructive" : "default"}
      className={cn(
        "inline-flex items-center gap-1",
        isLastMinute 
          ? "bg-red-100 text-red-800 border-red-200 hover:bg-red-200"
          : "bg-green-100 text-green-800 border-green-200 hover:bg-green-200",
        className
      )}
    >
      {showIcon && (
        isLastMinute ? (
          <Clock className="w-3 h-3" />
        ) : (
          <CheckCircle className="w-3 h-3" />
        )
      )}
      {performance.performanceLabel}
    </Badge>
  );
}