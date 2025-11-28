import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface LoadingSelectTriggerProps {
  className?: string;
  width?: string;
}

export function LoadingSelectTrigger({ className, width = "w-full" }: LoadingSelectTriggerProps) {
  return (
    <div className={cn("flex h-10 items-center justify-between rounded-md border border-input bg-background px-3 py-2", width, className)}>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-4 w-4 rounded-full" />
    </div>
  );
}

interface LoadingMenuListProps {
  itemCount?: number;
  className?: string;
}

export function LoadingMenuList({ itemCount = 4, className }: LoadingMenuListProps) {
  return (
    <div className={cn("flex flex-col gap-1 p-1", className)}>
      {Array.from({ length: itemCount }).map((_, i) => (
        <div key={i} className="flex items-center gap-2 rounded-sm px-2 py-1.5">
          <Skeleton className="h-4 w-4" />
          <Skeleton className="h-4 flex-1" />
        </div>
      ))}
    </div>
  );
}

interface LoadingCommandListProps {
  itemCount?: number;
  showSearch?: boolean;
  className?: string;
}

export function LoadingCommandList({ itemCount = 5, showSearch = true, className }: LoadingCommandListProps) {
  return (
    <div className={cn("flex flex-col", className)}>
      {showSearch && (
        <div className="flex items-center border-b px-3 py-2">
          <Skeleton className="h-4 w-4 mr-2" />
          <Skeleton className="h-4 flex-1" />
        </div>
      )}
      <div className="max-h-[200px] overflow-y-auto p-1">
        {Array.from({ length: itemCount }).map((_, i) => (
          <div key={i} className="flex items-center gap-2 rounded-sm px-2 py-1.5">
            <Skeleton className="h-4 w-4 rounded-sm" />
            <Skeleton className="h-4 flex-1 max-w-[180px]" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface LoadingDropdownMenuProps {
  itemCount?: number;
  showIcons?: boolean;
  className?: string;
}

export function LoadingDropdownMenu({ itemCount = 3, showIcons = true, className }: LoadingDropdownMenuProps) {
  return (
    <div className={cn("min-w-[180px] rounded-md border bg-popover p-1 shadow-md", className)}>
      {Array.from({ length: itemCount }).map((_, i) => (
        <div key={i} className="flex items-center gap-2 rounded-sm px-2 py-1.5">
          {showIcons && <Skeleton className="h-4 w-4" />}
          <Skeleton className="h-4 flex-1" />
        </div>
      ))}
    </div>
  );
}

interface LoadingFilterChipsProps {
  chipCount?: number;
  className?: string;
}

export function LoadingFilterChips({ chipCount = 4, className }: LoadingFilterChipsProps) {
  return (
    <div className={cn("flex items-center gap-2 overflow-x-auto", className)}>
      {Array.from({ length: chipCount }).map((_, i) => (
        <Skeleton 
          key={i} 
          className={cn("h-8 rounded-full flex-shrink-0", i === 0 ? "w-16" : i === 1 ? "w-24" : i === 2 ? "w-20" : "w-28")} 
        />
      ))}
    </div>
  );
}

interface LoadingTableRowsProps {
  rowCount?: number;
  columnCount?: number;
  className?: string;
}

export function LoadingTableRows({ rowCount = 5, columnCount = 5, className }: LoadingTableRowsProps) {
  return (
    <div className={cn("w-full", className)}>
      {Array.from({ length: rowCount }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex items-center gap-4 py-3 border-b border-neutral-secondary last:border-0">
          {Array.from({ length: columnCount }).map((_, colIndex) => (
            <Skeleton 
              key={colIndex} 
              className={cn("h-4", colIndex === 0 ? "w-24" : colIndex === columnCount - 1 ? "w-16" : "flex-1")} 
            />
          ))}
        </div>
      ))}
    </div>
  );
}

interface LoadingCardGridProps {
  cardCount?: number;
  className?: string;
}

export function LoadingCardGrid({ cardCount = 6, className }: LoadingCardGridProps) {
  return (
    <div className={cn("grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4", className)}>
      {Array.from({ length: cardCount }).map((_, i) => (
        <div key={i} className="rounded-lg border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <div className="flex items-center gap-2 pt-2">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface LoadingUserMenuProps {
  className?: string;
}

export function LoadingUserMenu({ className }: LoadingUserMenuProps) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Skeleton className="h-8 w-8 rounded-full" />
      <div className="hidden sm:flex flex-col gap-1">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-2.5 w-16" />
      </div>
    </div>
  );
}

interface LoadingSidebarProps {
  itemCount?: number;
  className?: string;
}

export function LoadingSidebar({ itemCount = 6, className }: LoadingSidebarProps) {
  return (
    <div className={cn("flex flex-col gap-1 p-2", className)}>
      {Array.from({ length: itemCount }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-md px-3 py-2">
          <Skeleton className="h-5 w-5" />
          <Skeleton className="h-4 flex-1" />
          {i < 2 && <Skeleton className="h-5 w-8 rounded-full" />}
        </div>
      ))}
    </div>
  );
}

interface LoadingSelectItemsProps {
  itemCount?: number;
  className?: string;
}

export function LoadingSelectItems({ itemCount = 5, className }: LoadingSelectItemsProps) {
  return (
    <div className={cn("flex flex-col gap-0.5 p-1", className)}>
      {Array.from({ length: itemCount }).map((_, i) => (
        <div key={i} className="flex items-center px-2 py-1.5">
          <Skeleton className={cn("h-4", i % 2 === 0 ? "w-3/4" : "w-1/2")} />
        </div>
      ))}
    </div>
  );
}
