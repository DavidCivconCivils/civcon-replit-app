// The edit screen beside its "Needs attention" checklist. On narrow screens the checklist
// is a bar stuck to the top. Without a checklist the content takes the full width.
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AttentionItem } from "@/lib/qbLineCoding";

interface Props {
  /** null hides the checklist */
  items: AttentionItem[] | null;
  /** The PO already exists in QuickBooks, which saving here doesn't change */
  alreadyInQuickBooks?: boolean;
  listsFailed?: boolean;
  loading?: boolean;
  children: ReactNode;
}

function jumpTo(targetId: string) {
  const target = document.getElementById(targetId);
  if (!target) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  target.querySelector<HTMLElement>('button[role="combobox"], button, input')?.focus({ preventScroll: true });
  const ring = ["ring-2", "ring-primary", "ring-offset-2"];
  target.classList.add(...ring);
  window.setTimeout(() => target.classList.remove(...ring), 1600);
}

export default function QbEditLayout({ items, alreadyInQuickBooks, listsFailed, loading, children }: Props) {
  const [open, setOpen] = useState(false);
  const required = items?.filter((i) => i.required) ?? [];
  const recommended = items?.filter((i) => !i.required) ?? [];
  const title = loading
    ? "Checking QuickBooks…"
    : required.length
      ? `Needs attention (${required.length})`
      : "Ready for QuickBooks";

  const group = (heading: string, list: AttentionItem[]) => list.length > 0 && (
    <div className="grid gap-1.5">
      <p className="text-xs font-semibold text-muted-foreground">{heading}</p>
      <ul className="grid gap-1.5">
        {list.map((item) => (
          <li key={item.targetId}>
            <button
              type="button"
              onClick={() => { setOpen(false); jumpTo(item.targetId); }}
              className={cn(
                "flex w-full items-start justify-between gap-2 rounded-lg border p-2 text-left text-xs",
                item.required ? "border-warning/60 bg-warning/10" : "border-border bg-background",
              )}
            >
              <span>{item.label}</span>
              <span className="shrink-0 font-semibold text-primary">Fix</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className={cn(items && "flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:items-start")}>
      {items && (
        <aside className="sticky -top-4 z-20 order-first sm:-top-6 lg:top-0 grid gap-3 rounded-lg border border-border bg-card p-3 shadow-sm lg:order-last lg:self-start" data-testid="qb-attention-panel">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold" role="status">
              {!loading && (required.length
                ? <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
                : <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />)}
              {title}
            </p>
            {items.length > 0 && (
              <Button type="button" variant="outline" size="sm" className="h-8 lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
                {open ? "Hide" : "Show"}
              </Button>
            )}
          </div>
          {alreadyInQuickBooks && (
            <p className="text-xs text-muted-foreground">This PO is already in QuickBooks. Changes saved here don't update it there.</p>
          )}
          {listsFailed && (
            <p className="text-xs text-destructive" role="alert">Couldn't load some QuickBooks lists. Coding you don't change is kept.</p>
          )}
          <div className={cn("max-h-[40vh] gap-3 overflow-y-auto lg:grid lg:max-h-[60vh]", open ? "grid" : "hidden")}>
            {group("Needed before QuickBooks", required)}
            {group("Recommended", recommended)}
          </div>
        </aside>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
