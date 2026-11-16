import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { AlertTriangle, BookOpen, Bug, Shield, Sparkles, Tag, TrendingUp } from "lucide-react";
import { apiRequest, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";
import { parseDateOnly } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type BuildInfo = {
  deployId: string;
  buildId: string;
  commit: string | null;
  commitDate: string | null;
  builtAt: string | null;
  forceUpdate: { at: string; byName: string } | null;
};

type ChangeLog = {
  id: number;
  version: string;
  type: string;
  title: string;
  description: string;
  howToUse?: string | null;
  releaseDate: string;
};

const TYPES: Record<string, { label: string; icon: typeof Sparkles; badge: string }> = {
  feature: { label: "New", icon: Sparkles, badge: "badge-soft-info" },
  improvement: { label: "Improved", icon: TrendingUp, badge: "badge-soft-success" },
  bugfix: { label: "Fixed", icon: Bug, badge: "badge-soft-warning" },
  security: { label: "Security", icon: Shield, badge: "badge-soft-danger" },
};

function formatDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseDateOnly(value) : new Date(value);
  return date && !Number.isNaN(date.getTime()) ? format(date, "d MMM yyyy") : null;
}

/** Header button showing the app version; opens the full release history. */
export function VersionInfo() {
  const { can } = usePermissions();
  const canViewChangelog = can("changelog.view");
  const [open, setOpen] = useState(false);

  const { data: build } = useQuery<BuildInfo>({ queryKey: ["/api/version"], staleTime: 5 * 60_000 });
  const { data: logs = [], isLoading } = useQuery<ChangeLog[]>({
    queryKey: ["/api/change-logs"],
    enabled: canViewChangelog,
  });

  // Entries come newest first; group them by release, keeping that order.
  const releases = useMemo(() => {
    const groups: { version: string; date: string; items: ChangeLog[] }[] = [];
    for (const log of logs) {
      const last = groups[groups.length - 1];
      if (last && last.version === log.version) last.items.push(log);
      else groups.push({ version: log.version, date: log.releaseDate, items: [log] });
    }
    return groups;
  }, [logs]);

  const version = releases[0]?.version ?? null;
  const label = version ? (version.startsWith("v") ? version : `v${version}`) : build?.commit ?? "Version";
  const buildLine = [
    build?.commit ? `Build ${build.commit}` : null,
    formatDay(build?.builtAt ?? build?.commitDate) ? `built ${formatDay(build?.builtAt ?? build?.commitDate)}` : null,
  ].filter(Boolean).join(", ");

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted border border-border hover:bg-accent transition-colors select-none min-h-[32px]"
        aria-label={`App version ${label}. Show release notes`}
        title="Version and release notes"
        data-testid="button-version"
      >
        <Tag className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
        <span className="hidden sm:inline text-xs font-medium text-foreground whitespace-nowrap">{label}</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Version {label}</DialogTitle>
            <DialogDescription>{buildLine || "Release notes for this app."}</DialogDescription>
          </DialogHeader>

          {can("system.maintenance") && <ForceUpdateControl lastForced={build?.forceUpdate ?? null} />}

          {!canViewChangelog ? (
            <p className="text-sm text-muted-foreground">You don't have access to the release notes.</p>
          ) : isLoading ? (
            <p className="text-sm text-muted-foreground">Loading release notes…</p>
          ) : releases.length === 0 ? (
            <p className="text-sm text-muted-foreground">No release notes yet.</p>
          ) : (
            <ScrollArea className="-mx-6 px-6 flex-1 min-h-0">
              <div className="space-y-6 pb-2">
                {releases.map((release, i) => (
                  <section key={`${release.version}-${i}`} aria-label={`Version ${release.version}`}>
                    <div className="sticky top-0 z-10 flex items-baseline justify-between gap-2 border-b bg-background py-1.5">
                      <h3 className="text-sm font-semibold">
                        {release.version}
                        {i === 0 && <span className="ml-2 text-xs font-normal text-primary">Current</span>}
                      </h3>
                      <span className="text-xs text-muted-foreground">{formatDay(release.date)}</span>
                    </div>
                    <ul className="mt-2 space-y-3">
                      {release.items.map((item) => {
                        const type = TYPES[item.type] ?? { label: item.type, icon: BookOpen, badge: "badge-soft-neutral" };
                        const Icon = type.icon;
                        return (
                          <li key={item.id} className="text-sm">
                            <div className="flex items-start gap-2">
                              <Badge variant="outline" className={`${type.badge} shrink-0 gap-1`}>
                                <Icon className="h-3 w-3" />
                                {type.label}
                              </Badge>
                              <span className="font-medium leading-6">{item.title}</span>
                            </div>
                            <p className="mt-1 text-muted-foreground whitespace-pre-line">{item.description}</p>
                            {item.howToUse && (
                              <p className="mt-1 text-xs text-muted-foreground whitespace-pre-line">
                                <span className="font-medium text-foreground">How to use: </span>
                                {item.howToUse}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Emergency: make every open tab reload after a 60-second warning. Administrators only. */
function ForceUpdateControl({ lastForced }: { lastForced: { at: string; byName: string } | null }) {
  const { toast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const force = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/admin/force-update")).json(),
    onSuccess: () => {
      setConfirming(false);
      toast({ title: "Update forced", description: "Every open tab will show a 60-second warning, then reload. Tabs opened from now on aren't affected." });
    },
    onError: (err: Error) => toast({ title: "Couldn't force the update", description: formatApiError(err), variant: "destructive" }),
  });
  const last = lastForced ? `Last forced ${format(new Date(lastForced.at), "d MMM yyyy, HH:mm")}${lastForced.byName ? ` by ${lastForced.byName}` : ""}.` : null;

  return (
    <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-amber-900 dark:text-amber-100">
            <span className="font-semibold">Emergency update.</span> Normally everyone moves to a new version by themselves within a few minutes. Use this only for an urgent fix: everyone with the app open gets a 60-second warning, then it reloads, losing anything unsaved.
          </p>
          {last && <p className="text-xs text-amber-800 dark:text-amber-200">{last}</p>}
          {confirming ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="destructive" className="min-h-[40px]" disabled={force.isPending} onClick={() => force.mutate()} data-testid="button-confirm-force-update">
                {force.isPending ? "Forcing…" : "Yes, reload everyone"}
              </Button>
              <Button size="sm" variant="outline" className="min-h-[40px]" disabled={force.isPending} onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="outline" className="min-h-[40px] border-amber-400" onClick={() => setConfirming(true)} data-testid="button-force-update">
              Force everyone to update
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
