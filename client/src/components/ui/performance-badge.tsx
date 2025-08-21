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
  
  // Shortened labels for better UI
  const shortLabel = isLastMinute ? 'Last Min' : 'On Time';
  
  return (
    <div
      className={cn(
        "inline-flex items-center justify-center p-1.5 rounded-full border transition-all duration-200 hover:shadow-sm cursor-help",
        isLastMinute 
          ? "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
          : "bg-green-50 text-green-700 border-green-200 hover:bg-green-100",
        className
      )}
      title={performance.performanceLabel} // Full text in tooltip
    >
      {isLastMinute ? (
        <Clock className="w-4 h-4 flex-shrink-0" />
      ) : (
        <CheckCircle className="w-4 h-4 flex-shrink-0" />
      )}
    </div>
  );
}