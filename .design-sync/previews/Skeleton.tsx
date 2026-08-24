import { Skeleton } from "civcon-ui";

export function Shapes() {
  return (
    <div className="flex items-center gap-4">
      <Skeleton className="h-10 w-10 rounded-full" />
      <Skeleton className="h-6 w-20 rounded-full" />
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-9 w-24 rounded-lg" />
    </div>
  );
}

export function RequisitionListLoading() {
  return (
    <div className="w-full max-w-lg divide-y divide-border rounded-lg border">
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0 flex-1">
          <Skeleton className="mb-2 h-4 w-48" />
          <Skeleton className="h-3 w-32" />
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0 flex-1">
          <Skeleton className="mb-2 h-4 w-56" />
          <Skeleton className="h-3 w-28" />
        </div>
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0 flex-1">
          <Skeleton className="mb-2 h-4 w-40" />
          <Skeleton className="h-3 w-36" />
        </div>
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
    </div>
  );
}

export function StatCardsLoading() {
  return (
    <div className="grid w-full max-w-xl grid-cols-3 gap-3">
      <div className="rounded-lg border p-4">
        <Skeleton className="mb-3 h-3 w-24" />
        <Skeleton className="h-7 w-20" />
      </div>
      <div className="rounded-lg border p-4">
        <Skeleton className="mb-3 h-3 w-28" />
        <Skeleton className="h-7 w-16" />
      </div>
      <div className="rounded-lg border p-4">
        <Skeleton className="mb-3 h-3 w-20" />
        <Skeleton className="h-7 w-24" />
      </div>
    </div>
  );
}

export function TableRowsLoading() {
  return (
    <div className="w-full max-w-xl space-y-3 rounded-lg border p-4">
      <div className="flex items-center gap-4">
        <Skeleton className="h-4 w-4 rounded-sm" />
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 flex-1" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="flex items-center gap-4">
        <Skeleton className="h-4 w-4 rounded-sm" />
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 flex-1" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="flex items-center gap-4">
        <Skeleton className="h-4 w-4 rounded-sm" />
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 flex-1" />
        <Skeleton className="h-4 w-16" />
      </div>
    </div>
  );
}
