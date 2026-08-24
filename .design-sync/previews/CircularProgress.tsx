import { CircularProgress } from "civcon-ui";

export function Basic() {
  return <CircularProgress value={86} />;
}

export function Thresholds() {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <CircularProgress value={92} size={110} />
      <CircularProgress value={68} size={110} />
      <CircularProgress value={41} size={110} />
    </div>
  );
}

export function Sizes() {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <CircularProgress value={78} size={80} strokeWidth={8} />
      <CircularProgress value={78} size={120} strokeWidth={12} />
      <CircularProgress value={78} size={160} strokeWidth={16} />
    </div>
  );
}

export function DepotScorecards() {
  return (
    <div className="flex flex-wrap items-start gap-8">
      <div className="text-center">
        <CircularProgress value={94} size={110} strokeWidth={10} />
        <p className="mt-2 text-sm font-medium">Leeds North</p>
        <p className="text-xs text-muted-foreground">42 orders delivered</p>
      </div>
      <div className="text-center">
        <CircularProgress value={71} size={110} strokeWidth={10} />
        <p className="mt-2 text-sm font-medium">Tyneside</p>
        <p className="text-xs text-muted-foreground">28 orders delivered</p>
      </div>
      <div className="text-center">
        <CircularProgress value={53} size={110} strokeWidth={10} />
        <p className="mt-2 text-sm font-medium">Bristol West</p>
        <p className="text-xs text-muted-foreground">19 orders delivered</p>
      </div>
    </div>
  );
}
