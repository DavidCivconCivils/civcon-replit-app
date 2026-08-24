import { Label, LoadingSelectTrigger } from "civcon-ui";

export function ProjectField() {
  return (
    <div className="w-80 space-y-1.5">
      <Label>Project</Label>
      <LoadingSelectTrigger />
    </div>
  );
}

export function FixedWidth() {
  return (
    <div className="space-y-1.5">
      <Label>Delivery method</Label>
      <LoadingSelectTrigger width="w-48" />
    </div>
  );
}

export function FilterBar() {
  return (
    <div className="grid w-full grid-cols-3 gap-3">
      <LoadingSelectTrigger />
      <LoadingSelectTrigger />
      <LoadingSelectTrigger />
    </div>
  );
}
