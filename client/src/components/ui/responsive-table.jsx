import React from 'react';
import { cn } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
export function ResponsiveTable({ children, className, minWidth = 640 }) {
    return (<div className="table-wrapper">
      <div className="table-container table-container-responsive">
        <table className={cn("table-modern", className)} style={{ '--table-min-width': `${minWidth}px` }}>
          {children}
        </table>
      </div>
    </div>);
}
export function ResponsiveTableHeader({ children, className }) {
    return (<thead className={cn("", className)}>
      {children}
    </thead>);
}
export function ResponsiveTableBody({ children, className }) {
    return (<tbody className={cn("", className)}>
      {children}
    </tbody>);
}
export function ResponsiveTableRow({ children, className, onClick }) {
    return (<tr className={cn("cursor-pointer", className)} onClick={onClick}>
      {children}
    </tr>);
}
export function ResponsiveTableCell({ children, className, hideOnMobile = false, hideOnTablet = false, essential = false, colSpan, onClick }) {
    const cellClasses = cn(essential && "col-essential", hideOnMobile && "col-hide-mobile", hideOnTablet && "col-hide-tablet", className);
    return (<td className={cellClasses} colSpan={colSpan} onClick={onClick}>
      {children}
    </td>);
}
export function ResponsiveTableHeaderCell({ children, className, hideOnMobile = false, hideOnTablet = false, essential = false }) {
    const cellClasses = cn(essential && "col-essential", hideOnMobile && "col-hide-mobile", hideOnTablet && "col-hide-tablet", className);
    return (<th className={cellClasses}>
      {children}
    </th>);
}
export function ResponsiveTableActions({ children, className }) {
    return (<div className={cn("table-actions", className)}>
      {children}
    </div>);
}
export function MobileCardList({ children, className }) {
    return (<div className={cn("card-list-mobile", className)}>
      {children}
    </div>);
}
export function MobileCardItem({ children, className, onClick }) {
    return (<Card className={cn("card-list-item cursor-pointer", className)} onClick={onClick}>
      <CardContent className="spacing-responsive-sm">
        {children}
      </CardContent>
    </Card>);
}
