import { LoadingCommandList } from "civcon-ui";

export function SupplierPicker() {
  return (
    <div className="w-80 rounded-lg border bg-popover shadow-md">
      <LoadingCommandList itemCount={5} />
    </div>
  );
}

export function WithoutSearch() {
  return (
    <div className="w-80 rounded-lg border bg-popover shadow-md">
      <LoadingCommandList itemCount={4} showSearch={false} />
    </div>
  );
}

export function LongProjectList() {
  return (
    <div className="w-80 rounded-lg border bg-popover shadow-md">
      <LoadingCommandList itemCount={8} />
    </div>
  );
}
