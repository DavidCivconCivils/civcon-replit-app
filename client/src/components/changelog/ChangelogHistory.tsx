import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { BookOpen, Bug, ChevronDown, ChevronRight, Shield, Sparkles, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { parseDateOnly } from "@/lib/utils";

export type ChangelogEntry = {
  id: number;
  version: string;
  type: string;
  title: string;
  description: string;
  howToUse?: string | null;
  releaseDate: string;
  isRead?: boolean;
};

export const CHANGELOG_TYPES: Record<string, { label: string; icon: typeof Sparkles; badge: string }> = {
  feature: { label: "New", icon: Sparkles, badge: "badge-soft-info" },
  improvement: { label: "Improved", icon: TrendingUp, badge: "badge-soft-success" },
  bugfix: { label: "Fixed", icon: Bug, badge: "badge-soft-warning" },
  security: { label: "Security", icon: Shield, badge: "badge-soft-danger" },
};

export function formatDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseDateOnly(value) : new Date(value);
  return date && !Number.isNaN(date.getTime()) ? format(date, "d MMM yyyy") : null;
}

type Release<T> = { key: string; version: string; date: string; items: T[] };
type Month<T> = { key: string; label: string; releases: Release<T>[]; count: number };
type Year<T> = { key: string; months: Month<T>[]; count: number };

function groupLogs<T extends ChangelogEntry>(logs: T[]): Year<T>[] {
  const years: Year<T>[] = [];
  let releaseNo = 0;
  for (const log of logs) {
    const d = parseDateOnly(log.releaseDate) ?? new Date(log.releaseDate);
    const valid = !Number.isNaN(d.getTime());
    const yKey = valid ? String(d.getFullYear()) : "Undated";
    const mKey = valid ? format(d, "yyyy-MM") : "undated";
    const mLabel = valid ? format(d, "MMMM") : "Undated";

    let year = years.find((y) => y.key === yKey);
    if (!year) years.push((year = { key: yKey, months: [], count: 0 }));
    let month = year.months.find((m) => m.key === mKey);
    if (!month) year.months.push((month = { key: mKey, label: mLabel, releases: [], count: 0 }));

    const last = month.releases[month.releases.length - 1];
    if (last && last.version === log.version && last.date === log.releaseDate) last.items.push(log);
    else month.releases.push({ key: `rel-${releaseNo++}`, version: log.version, date: log.releaseDate, items: [log] });
    month.count++;
    year.count++;
  }
  return years;
}

interface Props<T extends ChangelogEntry> {
  logs: T[];
  onItemClick?: (log: T) => void;
  renderItemExtra?: (log: T) => ReactNode;
}

/** Release history: a Year > Month > Release tree beside a scrollable list. */
export function ChangelogHistory<T extends ChangelogEntry>({ logs, onItemClick, renderItemExtra }: Props<T>) {
  const years = useMemo(() => groupLogs(logs), [logs]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    // Everything but the newest year and month starts collapsed.
    const set = new Set<string>();
    years.forEach((y, yi) => {
      if (yi > 0) set.add(y.key);
      y.months.forEach((m, mi) => { if (yi > 0 || mi > 0) set.add(m.key); });
    });
    return set;
  });
  const [active, setActive] = useState<string | null>(years[0]?.months[0]?.releases[0]?.key ?? null);
  const jumping = useRef(false);

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const jumpTo = (key: string) => {
    const root = scrollRef.current;
    const el = root?.querySelector<HTMLElement>(`[data-release="${key}"]`);
    if (!root || !el) return;
    jumping.current = true;
    setActive(key);
    root.scrollTo({ top: el.offsetTop - root.offsetTop, behavior: "smooth" });
    window.setTimeout(() => { jumping.current = false; }, 600);
  };

  // Keep the tree highlight in step with what's scrolled into view.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (jumping.current) return;
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const key = hit?.target.getAttribute("data-release");
        if (key) setActive(key);
      },
      { root, rootMargin: "0px 0px -70% 0px" },
    );
    root.querySelectorAll("[data-release]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [years]);

  // Expand the branch containing the active release so it is visible in the tree.
  useEffect(() => {
    if (!active) return;
    for (const y of years) for (const m of y.months) {
      if (m.releases.some((r) => r.key === active)) {
        setCollapsed((prev) => {
          if (!prev.has(y.key) && !prev.has(m.key)) return prev;
          const next = new Set(prev);
          next.delete(y.key);
          next.delete(m.key);
          return next;
        });
      }
    }
  }, [active, years]);

  const jumpOptions = years.flatMap((y) => y.months.flatMap((m) => m.releases.map((r) => ({ key: r.key, label: `${r.version} · ${formatDay(r.date) ?? m.label}` }))));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 sm:h-[60vh] sm:flex-none sm:flex-row">
      <div className="sm:hidden">
        <Select value={active ?? undefined} onValueChange={jumpTo}>
          <SelectTrigger className="min-h-[40px]" aria-label="Jump to release"><SelectValue placeholder="Jump to…" /></SelectTrigger>
          <SelectContent className="max-h-72">
            {jumpOptions.map((o) => <SelectItem key={o.key} value={o.key}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <nav aria-label="Release history by date" className="hidden w-52 shrink-0 overflow-y-auto border-r pr-2 text-sm sm:block">
        {years.map((y) => (
          <div key={y.key} className="mb-1">
            <button type="button" onClick={() => toggle(y.key)} aria-expanded={!collapsed.has(y.key)} className="flex w-full items-center gap-1 rounded px-1 py-1 font-semibold hover:bg-accent">
              {collapsed.has(y.key) ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {y.key}
              <span className="ml-auto text-xs font-normal text-muted-foreground">{y.count}</span>
            </button>
            {!collapsed.has(y.key) && y.months.map((m) => (
              <div key={m.key} className="ml-3">
                <button type="button" onClick={() => toggle(m.key)} aria-expanded={!collapsed.has(m.key)} className="flex w-full items-center gap-1 rounded px-1 py-1 hover:bg-accent">
                  {collapsed.has(m.key) ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {m.label}
                  <span className="ml-auto text-xs text-muted-foreground">{m.count}</span>
                </button>
                {!collapsed.has(m.key) && m.releases.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => jumpTo(r.key)}
                    className={`ml-4 block w-[calc(100%-1rem)] truncate rounded px-2 py-1 text-left text-xs hover:bg-accent ${active === r.key ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground"}`}
                  >
                    {r.version} · {format(parseDateOnly(r.date) ?? new Date(r.date), "d MMM")}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ))}
      </nav>

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto pr-2 max-sm:max-h-[60vh]" data-testid="changelog-history-list">
        {years.map((y) => y.months.map((m) => (
          <section key={m.key} className="mb-6">
            <h3 className="sticky top-0 z-10 border-b bg-background py-1.5 text-sm font-semibold">{m.label} {y.key !== "Undated" ? y.key : ""}</h3>
            {m.releases.map((r) => (
              <div key={r.key} data-release={r.key} className="mt-3 scroll-mt-10">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{r.version}</span>
                  <span className="text-xs text-muted-foreground">{formatDay(r.date)}</span>
                </div>
                <ul className="mt-2 space-y-3">
                  {r.items.map((item) => {
                    const type = CHANGELOG_TYPES[item.type] ?? { label: item.type, icon: BookOpen, badge: "badge-soft-neutral" };
                    const Icon = type.icon;
                    return (
                      <li key={item.id} className="text-sm">
                        <div
                          className={onItemClick ? "cursor-pointer rounded-md p-1 -m-1 hover:bg-accent/50" : undefined}
                          onClick={onItemClick ? () => onItemClick(item) : undefined}
                          onKeyDown={onItemClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onItemClick(item); } } : undefined}
                          role={onItemClick ? "button" : undefined}
                          tabIndex={onItemClick ? 0 : undefined}
                        >
                          <div className="flex items-start gap-2">
                            <Badge variant="outline" className={`${type.badge} shrink-0 gap-1`}>
                              <Icon className="h-3 w-3" />
                              {type.label}
                            </Badge>
                            <span className="flex-1 font-medium leading-6">{item.title}</span>
                            {item.isRead === false && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                            {renderItemExtra?.(item)}
                          </div>
                          <p className="mt-1 whitespace-pre-line text-muted-foreground">{item.description}</p>
                          {item.howToUse && (
                            <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">How to use: </span>
                              {item.howToUse}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        )))}
      </div>
    </div>
  );
}
