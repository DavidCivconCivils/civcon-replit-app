import { LoadingCardGrid } from "civcon-ui";

export function OrdersMobileFallback() {
  return (
    <div className="w-full space-y-3">
      <p className="text-sm text-muted-foreground">Loading purchase orders…</p>
      <LoadingCardGrid cardCount={4} />
    </div>
  );
}

export function ProjectDirectory() {
  return (
    <div className="w-full">
      <LoadingCardGrid cardCount={6} />
    </div>
  );
}

export function TwoColumnDepots() {
  return (
    <div className="w-full">
      <LoadingCardGrid cardCount={2} className="grid-cols-2" />
    </div>
  );
}
