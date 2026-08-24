import { Progress } from "civcon-ui";

export function Basic() {
  return (
    <div className="w-72">
      <Progress value={64} />
    </div>
  );
}

export function Steps() {
  return (
    <div className="w-72 space-y-4">
      <Progress value={0} />
      <Progress value={25} />
      <Progress value={50} />
      <Progress value={75} />
      <Progress value={100} />
    </div>
  );
}

export function LabelledMetrics() {
  return (
    <div className="w-72 space-y-4 text-sm">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span>PO email open rate</span>
          <span className="text-muted-foreground tabular-nums">72%</span>
        </div>
        <Progress value={72} />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span>Supplier insurance on file</span>
          <span className="text-muted-foreground tabular-nums">45%</span>
        </div>
        <Progress value={45} />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span>Requisitions closed this month</span>
          <span className="text-muted-foreground tabular-nums">88%</span>
        </div>
        <Progress value={88} />
      </div>
    </div>
  );
}

export function BudgetDrawdown() {
  return (
    <div className="w-72 space-y-4 text-sm">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-medium">Ravenswood Viaduct</span>
          <span className="text-muted-foreground tabular-nums">
            £412,880 / £620,000
          </span>
        </div>
        <Progress value={67} className="h-2" />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-medium">A38 Culvert Renewal</span>
          <span className="text-muted-foreground tabular-nums">
            £88,105 / £240,000
          </span>
        </div>
        <Progress value={37} className="h-2" />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-medium">Tyneside Depot Yard</span>
          <span className="text-muted-foreground tabular-nums">
            £151,940 / £160,000
          </span>
        </div>
        <Progress value={95} className="h-2" />
      </div>
    </div>
  );
}
