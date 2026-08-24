import { Separator, ThemeToggle } from "civcon-ui";

export function Basic() {
  return <ThemeToggle />;
}

export function InTopBar() {
  return (
    <div className="flex w-80 items-center justify-between rounded-lg border border-border px-3 py-2">
      <div className="text-sm font-medium">CivCon Procurement</div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Depot 3</span>
        <Separator orientation="vertical" className="h-5" />
        <ThemeToggle />
      </div>
    </div>
  );
}
