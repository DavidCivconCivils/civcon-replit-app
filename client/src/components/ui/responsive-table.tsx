import React from 'react';
import { cn } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';

interface ResponsiveTableProps {
  children: React.ReactNode;
  className?: string;
  /**
   * Minimum table width in px before horizontal scrolling kicks in.
   * Default 640 lets simple tables shrink to fit small screens; dense
   * tables can opt into a wider floor (e.g. 800/960).
   */
  minWidth?: number;
}

interface ResponsiveTableHeaderProps {
  children: React.ReactNode;
  className?: string;
}

interface ResponsiveTableBodyProps {
  children: React.ReactNode;
  className?: string;
}

interface ResponsiveTableRowProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

interface ResponsiveTableCellProps {
  children: React.ReactNode;
  className?: string;
  hideOnMobile?: boolean;
  hideOnTablet?: boolean;
  essential?: boolean;
  colSpan?: number;
  onClick?: (e: React.MouseEvent) => void;
}

interface ResponsiveTableActionsProps {
  children: React.ReactNode;
  className?: string;
}

export function ResponsiveTable({ children, className, minWidth = 640 }: ResponsiveTableProps) {
  return (
    <div className="table-wrapper">
      <div className="table-container table-container-responsive">
        <table
          className={cn("table-modern", className)}
          style={{ '--table-min-width': `${minWidth}px` } as React.CSSProperties}
        >
          {children}
        </table>
      </div>
    </div>
  );
}

export function ResponsiveTableHeader({ children, className }: ResponsiveTableHeaderProps) {
  return (
    <thead className={cn("", className)}>
      {children}
    </thead>
  );
}

export function ResponsiveTableBody({ children, className }: ResponsiveTableBodyProps) {
  return (
    <tbody className={cn("", className)}>
      {children}
    </tbody>
  );
}

export function ResponsiveTableRow({ children, className, onClick }: ResponsiveTableRowProps) {
  return (
    <tr 
      className={cn("cursor-pointer", className)} 
      onClick={onClick}
    >
      {children}
    </tr>
  );
}

export function ResponsiveTableCell({
  children,
  className,
  hideOnMobile = false,
  hideOnTablet = false,
  essential = false,
  colSpan,
  onClick
}: ResponsiveTableCellProps) {
  const cellClasses = cn(
    essential && "col-essential",
    hideOnMobile && "col-hide-mobile",
    hideOnTablet && "col-hide-tablet",
    className
  );

  return (
    <td className={cellClasses} colSpan={colSpan} onClick={onClick}>
      {children}
    </td>
  );
}

export function ResponsiveTableHeaderCell({ 
  children, 
  className, 
  hideOnMobile = false, 
  hideOnTablet = false,
  essential = false 
}: ResponsiveTableCellProps) {
  const cellClasses = cn(
    essential && "col-essential",
    hideOnMobile && "col-hide-mobile",
    hideOnTablet && "col-hide-tablet",
    className
  );

  return (
    <th className={cellClasses}>
      {children}
    </th>
  );
}

export function ResponsiveTableActions({ children, className }: ResponsiveTableActionsProps) {
  return (
    <div className={cn("table-actions", className)}>
      {children}
    </div>
  );
}

// Mobile card fallback component
interface MobileCardListProps {
  children: React.ReactNode;
  className?: string;
  // Width at which the desktop table takes over. Must match the table's
  // `hidden sm:block` / `hidden md:block`, or neither shows in between.
  breakpoint?: "sm" | "md";
}

export function MobileCardList({ children, className, breakpoint = "sm" }: MobileCardListProps) {
  return (
    <div className={cn(breakpoint === "md" ? "block md:hidden space-y-3" : "card-list-mobile", className)}>
      {children}
    </div>
  );
}

interface MobileCardItemProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export function MobileCardItem({ children, className, onClick }: MobileCardItemProps) {
  return (
    <Card className={cn("card-list-item cursor-pointer", className)} onClick={onClick}>
      <CardContent className="spacing-responsive-sm">
        {children}
      </CardContent>
    </Card>
  );
}