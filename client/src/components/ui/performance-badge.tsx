import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Clock, CheckCircle, AlertTriangle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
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
  
  // Create detailed tooltip content
  const getTooltipContent = () => {
    if (isLastMinute) {
      return (
        <div className="space-y-1">
          <p className="font-semibold flex items-center gap-1">
            <AlertTriangle size={14} />
            Last Minute Delivery
          </p>
          <p className="text-xs">Delivered within 2 days of requisition</p>
          <p className="text-xs opacity-90">{performance.performanceLabel}</p>
        </div>
      );
    }
    return (
      <div className="space-y-1">
        <p className="font-semibold flex items-center gap-1">
          <CheckCircle size={14} />
          On-Time Delivery
        </p>
        <p className="text-xs">Delivered with adequate lead time</p>
        <p className="text-xs opacity-90">{performance.performanceLabel}</p>
      </div>
    );
  };
  
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={cn(
              "inline-flex items-center justify-center p-1.5 rounded-full border transition-all duration-200 hover:shadow-sm cursor-help",
              isLastMinute 
                ? "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
                : "bg-green-50 text-green-700 border-green-200 hover:bg-green-100",
              className
            )}
          >
            {isLastMinute ? (
              <Clock className="w-4 h-4 flex-shrink-0" />
            ) : (
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
            )}
          </div>
        </TooltipTrigger>
        <TooltipContent className="max-w-[250px]">
          {getTooltipContent()}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}