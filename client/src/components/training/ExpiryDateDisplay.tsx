import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface ExpiryDateDisplayProps {
  date: string | Date;
  className?: string;
  showDaysRemaining?: boolean;
}

export function ExpiryDateDisplay({ date, className, showDaysRemaining = false }: ExpiryDateDisplayProps) {
  const expiryDate = typeof date === 'string' ? new Date(date) : date;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const daysUntilExpiry = Math.ceil((expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  
  const getDateStyle = () => {
    if (daysUntilExpiry < 0) {
      return "text-red-600 dark:text-red-500 font-bold";
    }
    if (daysUntilExpiry <= 30) {
      return "text-orange-600 dark:text-orange-500 font-bold";
    }
    if (daysUntilExpiry <= 90) {
      return "text-amber-600 dark:text-amber-500";
    }
    return "text-muted-foreground dark:text-muted-foreground";
  };

  const formattedDate = format(expiryDate, "MMM d, yyyy");
  
  const getDaysText = () => {
    if (daysUntilExpiry < 0) {
      return `(${Math.abs(daysUntilExpiry)} days overdue)`;
    }
    if (daysUntilExpiry === 0) {
      return "(expires today)";
    }
    if (daysUntilExpiry === 1) {
      return "(1 day left)";
    }
    return `(${daysUntilExpiry} days left)`;
  };

  return (
    <span className={cn(getDateStyle(), className)}>
      {formattedDate}
      {showDaysRemaining && daysUntilExpiry <= 90 && (
        <span className="ml-1 text-xs opacity-80">{getDaysText()}</span>
      )}
    </span>
  );
}

export function getExpiryDateStyle(date: string | Date): string {
  const expiryDate = typeof date === 'string' ? new Date(date) : date;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const daysUntilExpiry = Math.ceil((expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  
  if (daysUntilExpiry < 0) {
    return "text-red-600 dark:text-red-500 font-bold";
  }
  if (daysUntilExpiry <= 30) {
    return "text-orange-600 dark:text-orange-500 font-bold";
  }
  if (daysUntilExpiry <= 90) {
    return "text-amber-600 dark:text-amber-500";
  }
  return "text-muted-foreground dark:text-muted-foreground";
}
