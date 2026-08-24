import { LoadingMenuList } from "civcon-ui";

export function RowActionsMenu() {
  return (
    <div className="w-56 rounded-lg border bg-popover shadow-md">
      <LoadingMenuList />
    </div>
  );
}

export function CompactMenu() {
  return (
    <div className="w-56 rounded-lg border bg-popover shadow-md">
      <LoadingMenuList itemCount={2} />
    </div>
  );
}

export function OrderStatusMenu() {
  return (
    <div className="w-56 rounded-lg border bg-popover shadow-md">
      <LoadingMenuList itemCount={7} />
    </div>
  );
}
