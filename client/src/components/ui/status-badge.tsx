import { cn } from "@/lib/utils";
import { getRequisitionStatusConfig, getPurchaseOrderStatusConfig } from "@/lib/utils";

interface StatusBadgeProps {
  status: string;
  type?: "requisition" | "purchase_order";
  variant?: "default" | "compact" | "detailed";
  className?: string;
}

export function StatusBadge({ status, type = "requisition", variant = "default", className }: StatusBadgeProps) {
  const config = type === "purchase_order" 
    ? getPurchaseOrderStatusConfig(status)
    : getRequisitionStatusConfig(status);
  
  if (variant === "compact") {
    return (
      <span
        className={cn(
          "inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border",
          config.bgColor,
          config.textColor,
          config.borderColor,
          className
        )}
      >
        {config.icon && <span className="mr-1">{config.icon}</span>}
        {config.label}
      </span>
    );
  }

  if (variant === "detailed") {
    return (
      <div
        className={cn(
          "inline-flex items-center px-3 py-2 rounded-lg text-sm font-medium border shadow-sm",
          config.bgColor,
          config.textColor,
          config.borderColor,
          className
        )}
      >
        {config.icon && <span className="mr-2 text-base">{config.icon}</span>}
        <span>{config.label}</span>
      </div>
    );
  }

  // Default variant
  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border",
        config.bgColor,
        config.textColor,
        config.borderColor,
        className
      )}
    >
      {config.icon && <span className="mr-1.5">{config.icon}</span>}
      {config.label}
    </span>
  );
}