import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { AlertTriangle, Tag } from "lucide-react";
import { apiRequest, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";
import { ChangelogHistory, formatDay, type ChangelogEntry } from "@/components/changelog/ChangelogHistory";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type BuildInfo = {
  deployId: string;
  buildId: string;
  commit: string | null;
  commitDate: string | null;
  builtAt: string | null;
  forceUpdate: { at: string; byName: string } | null;
};

/** Header button showing the app version; opens the full release history. */
export function VersionInfo() {
  const { can } = usePermissions();
  const canViewChangelog = can("changelog.view");
  const [open, setOpen] = useState(false);

  const { data: build } = useQuery<BuildInfo>({ queryKey: ["/api/version"], staleTime: 5 * 60_000 });
  const { data: logs = [], isLoading } = useQuery<ChangelogEntry[]>({
    queryKey: ["/api/change-logs"],
    enabled: canViewChangelog,
  });

  // Entries come newest first; consecutive entries of one version form a release.
  const version = logs[0]?.version ?? null;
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
        <DialogContent className="sm:max-w-4xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Version {label}</DialogTitle>
            <DialogDescription>{buildLine || "Release notes for this app."}</DialogDescription>
          </DialogHeader>

          {can("system.maintenance") && <ForceUpdateControl lastForced={build?.forceUpdate ?? null} />}

          {!canViewChangelog ? (
            <p className="text-sm text-muted-foreground">You don't have access to the release notes.</p>
          ) : isLoading ? (
            <p className="text-sm text-muted-foreground">Loading release notes…</p>
          ) : logs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No release notes yet.</p>
          ) : (
            <ChangelogHistory logs={logs} />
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
