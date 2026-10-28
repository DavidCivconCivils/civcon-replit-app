import { createElement, useEffect } from "react";
import { subscribeToServerEvents } from "@/hooks/useWebSocket";
import { toast } from "@/hooks/use-toast";
import { ToastAction, type ToastActionElement } from "@/components/ui/toast";

// Each server start sends a new deployId in its `server_hello`. When it
// changes, offer a reload instead of forcing one, so unsaved forms aren't lost.
export function useDeploymentReload() {
  useEffect(() => {
    let deployId: string | null = null;
    let notified = false;

    return subscribeToServerEvents((message) => {
      if (message.type !== "server_hello" || !message.deployId) return;
      if (deployId === null) {
        deployId = message.deployId;
        return;
      }
      if (message.deployId === deployId || notified) return;
      notified = true;
      toast({
        title: "A new version is available",
        description: "Save any work in progress, then reload to update.",
        duration: Infinity,
        action: createElement(
          ToastAction,
          { altText: "Reload the page", onClick: () => window.location.reload() },
          "Reload",
        ) as unknown as ToastActionElement,
      });
    });
  }, []);
}
