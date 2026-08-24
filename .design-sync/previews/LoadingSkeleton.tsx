import { LoadingSkeleton } from "civcon-ui";

export function Variants() {
  return (
    <div className="grid w-full max-w-xl grid-cols-4 items-start gap-4">
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">circular</p>
        <LoadingSkeleton variant="circular" className="h-12 w-12" />
      </div>
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">text</p>
        <LoadingSkeleton variant="text" />
      </div>
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">default</p>
        <LoadingSkeleton className="h-9 w-full" />
      </div>
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">card</p>
        <LoadingSkeleton variant="card" className="w-full" />
      </div>
    </div>
  );
}

export function MultilineText() {
  return (
    <div className="w-full max-w-md">
      <LoadingSkeleton variant="text" lines={4} />
    </div>
  );
}

export function SupplierCardLoading() {
  return (
    <div className="w-full max-w-md rounded-lg border p-4">
      <div className="mb-4 flex items-center gap-3">
        <LoadingSkeleton variant="circular" className="h-10 w-10" />
        <div className="flex-1 space-y-2">
          <LoadingSkeleton variant="text" className="w-40" />
          <LoadingSkeleton variant="text" className="w-24" />
        </div>
      </div>
      <LoadingSkeleton variant="text" lines={3} />
    </div>
  );
}

export function OrderSummaryLoading() {
  return (
    <div className="grid w-full max-w-xl grid-cols-2 gap-4">
      <div className="space-y-3 rounded-lg border p-4">
        <LoadingSkeleton variant="text" className="w-32" />
        <LoadingSkeleton className="h-8 w-24" />
        <LoadingSkeleton variant="text" lines={2} />
      </div>
      <div className="space-y-3 rounded-lg border p-4">
        <LoadingSkeleton variant="text" className="w-28" />
        <LoadingSkeleton className="h-8 w-20" />
        <LoadingSkeleton variant="text" lines={2} />
      </div>
    </div>
  );
}
