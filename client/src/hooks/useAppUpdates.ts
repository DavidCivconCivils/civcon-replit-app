import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { subscribeToServerEvents } from "@/hooks/useWebSocket";
import { forcedReloadAt, isNewBuildLive, isStaleCodeError, looksLikeAForm, type VersionResponse } from "@/lib/appUpdate";

const CHECK_EVERY_MS = 60_000;
const STALE_RELOAD_KEY = "app:staleCodeReloadAt";
const FORCE_HANDLED_KEY = "app:forceUpdateHandled";

function readHandled(): string | null {
  try {
    return localStorage.getItem(FORCE_HANDLED_KEY);
  } catch {
    return null;
  }
}

export type AppUpdateState = {
  /** A newer build is live; this tab will update at the next safe moment. */
  updateReady: boolean;
  /** An emergency update was forced: the tab reloads at this time (ms since epoch). */
  forcedAt: number | null;
  forcedBy: string | null;
  reloadNow: () => void;
};

const BUILD_ID = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev";
const LOADED_AT = Date.now();

function reload() {
  window.location.reload();
}

// Nothing open that a reload would throw away: no dialog, not on a form page, not typing.
function safeToReloadUnseen(): boolean {
  if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return false;
  if (looksLikeAForm(window.location.pathname)) return false;
  const active = document.activeElement;
  return !(active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));
}

/**
 * Keeps this tab on the live build:
 * - checks the server's build every minute, on returning to the tab and when the live
 *   connection (re)connects;
 * - once a newer build is live, reloads on the next page change, or straight away while the tab
 *   is in the background and nothing is being edited; until then the caller shows a banner;
 * - an emergency update (forced by an administrator) reloads after a countdown;
 * - if a page's code fails to load because a newer build replaced it, reloads once.
 */
export function useAppUpdates(): AppUpdateState {
  const [updateReady, setUpdateReady] = useState(false);
  const [forcedAt, setForcedAt] = useState<number | null>(null);
  const [forcedBy, setForcedBy] = useState<string | null>(null);
  const updateReadyRef = useRef(false);
  updateReadyRef.current = updateReady;
  const forceStampRef = useRef<string | null>(null);

  // Remember this forced update was acted on, so the reloaded tab doesn't show it again.
  const reloadForForced = useCallback(() => {
    try {
      if (forceStampRef.current) localStorage.setItem(FORCE_HANDLED_KEY, forceStampRef.current);
    } catch {
      // storage unavailable: the clock-corrected check still applies
    }
    reload();
  }, []);

  const check = useCallback(async () => {
    try {
      const res = await fetch("/api/version", { cache: "no-store", credentials: "include" });
      if (!res.ok) return;
      const version = (await res.json()) as VersionResponse;
      // Re-evaluated every time: during a switchover a tab can briefly reach an older server.
      setUpdateReady(isNewBuildLive(BUILD_ID, version.buildId));
      const at = forcedReloadAt(LOADED_AT, version, Date.now(), readHandled());
      if (at !== null) {
        forceStampRef.current = version.forceUpdate?.at ?? null;
        setForcedAt((prev) => prev ?? at);
        setForcedBy(version.forceUpdate?.byName || null);
      }
    } catch {
      // offline or server restarting: try again next time
    }
  }, []);

  // Regular checks, and on returning to the tab.
  useEffect(() => {
    void check();
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check();
      else if (updateReadyRef.current && safeToReloadUnseen()) reload();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [check]);

  // The live connection says hello on every (re)connect, and announces forced updates.
  useEffect(
    () =>
      subscribeToServerEvents((message: any) => {
        if (message?.type === "force_update") void check();
        else if (message?.type === "server_hello" && message.buildId) setUpdateReady(isNewBuildLive(BUILD_ID, message.buildId));
      }),
    [check],
  );

  // A newer build is live and the tab is already in the background: update it now.
  useEffect(() => {
    if (updateReady && document.visibilityState === "hidden" && safeToReloadUnseen()) reload();
  }, [updateReady]);

  // Moving to another page is a natural moment: load it from the new build.
  const [location] = useLocation();
  const firstLocation = useRef(location);
  useEffect(() => {
    if (updateReady && location !== firstLocation.current) reload();
    firstLocation.current = location;
  }, [location, updateReady]);

  // Emergency countdown.
  useEffect(() => {
    if (forcedAt === null) return;
    const timer = window.setTimeout(reloadForForced, Math.max(0, forcedAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [forcedAt, reloadForForced]);

  // A page's code was replaced by a newer build (old tab): reload once instead of breaking.
  useEffect(() => {
    const recover = (event?: Event) => {
      let last = 0;
      try {
        last = Number(sessionStorage.getItem(STALE_RELOAD_KEY) ?? 0);
      } catch {
        // storage unavailable: still reload, the timestamp guard just won't apply
      }
      if (Date.now() - last < 30_000) return; // just tried; let the error show rather than loop
      event?.preventDefault();
      try {
        sessionStorage.setItem(STALE_RELOAD_KEY, String(Date.now()));
      } catch {
        // ignore
      }
      reload();
    };
    const onPreloadError = (event: Event) => recover(event);
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isStaleCodeError(event.reason?.message ?? String(event.reason))) recover(event);
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("vite:preloadError", onPreloadError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return { updateReady, forcedAt, forcedBy, reloadNow: forcedAt !== null ? reloadForForced : reload };
}
