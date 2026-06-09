import * as React from "react";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Right-aligned actions slot (buttons, filters, etc.). */
  actions?: React.ReactNode;
  className?: string;
  /** Optional leading element (icon/avatar) shown left of the title. */
  icon?: React.ReactNode;
}

/**
 * Standard page header: title + optional subtitle on the left, actions on the
 * right. Replaces the per-page ad-hoc header markup so every page reads the same.
 */
export function PageHeader({ title, subtitle, actions, className, icon }: PageHeaderProps) {
  return (
    <div
      className={cn(
        "mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon && <div className="flex-shrink-0">{icon}</div>}
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 sm:flex-shrink-0">{actions}</div>
      )}
    </div>
  );
}
