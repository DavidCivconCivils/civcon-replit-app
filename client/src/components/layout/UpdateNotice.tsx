import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppUpdates } from "@/hooks/useAppUpdates";

/**
 * Update prompts. A newer build gets a banner that can't be dismissed (the tab also updates by
 * itself on the next page change); a forced update gets a full-screen countdown.
 */
export function UpdateNotice() {
  const { updateReady, forcedAt, forcedBy, reloadNow } = useAppUpdates();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (forcedAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [forcedAt]);

  if (forcedAt !== null) {
    const seconds = Math.max(0, Math.ceil((forcedAt - now) / 1000));
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="alertdialog" aria-modal="true" aria-labelledby="forced-update-title" aria-describedby="forced-update-text">
        <div className="w-full max-w-md rounded-lg border bg-background p-6 shadow-xl">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 flex-shrink-0 text-amber-600" />
            <div className="space-y-2">
              <h2 id="forced-update-title" className="text-lg font-semibold">Urgent update</h2>
              <p id="forced-update-text" className="text-sm text-muted-foreground">
                {forcedBy ? `${forcedBy} has asked everyone to update the app.` : "Everyone has been asked to update the app."} Save or note down anything you're working on: the app reloads in{" "}
                <span className="font-semibold tabular-nums text-foreground">{seconds}s</span>.
              </p>
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <Button onClick={reloadNow} className="min-h-[44px]">
              <RefreshCw className="mr-2 h-4 w-4" />
              Reload now
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!updateReady) return null;
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-[90] border-t border-blue-200 bg-blue-50 px-4 py-3 shadow-lg dark:border-blue-900 dark:bg-blue-950"
      role="status"
      data-testid="update-banner"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-blue-900 dark:text-blue-100">
          <span className="font-semibold">A new version of the app is ready.</span> It loads when you next change page, or reload now once you've saved your work.
        </p>
        <Button size="sm" onClick={reloadNow} className="min-h-[40px] shrink-0">
          <RefreshCw className="mr-2 h-4 w-4" />
          Reload now
        </Button>
      </div>
    </div>
  );
}
