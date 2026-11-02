import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Clock } from "lucide-react";

const DEFAULT_SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const DEFAULT_WARNING_BEFORE_MS = 5 * 60 * 1000; // 5 minutes before timeout
const TICK_MS = 1000;
const BROADCAST_THROTTLE_MS = 5000;
const SESSION_EXPIRED_URL = "/login?session_expired=true";

interface SessionTimeoutContextValue {
  resetTimer: () => void;
  isActive: boolean;
}

const SessionTimeoutContext = createContext<SessionTimeoutContextValue | null>(null);

export function useSessionTimeout() {
  const context = useContext(SessionTimeoutContext);
  if (!context) {
    return { resetTimer: () => {}, isActive: true };
  }
  return context;
}

interface SessionTimeoutProviderProps {
  children: React.ReactNode;
  isAuthenticated: boolean;
}

// Logs the user out after a period without real input (pointer, keyboard,
// touch, scroll) or mutations. Background polling never counts as activity.
// Activity and logout are shared across tabs via BroadcastChannel.
export function SessionTimeoutProvider({ children, isAuthenticated }: SessionTimeoutProviderProps) {
  const [showWarning, setShowWarning] = useState(false);
  const [countdown, setCountdown] = useState(DEFAULT_WARNING_BEFORE_MS);
  const [isActive, setIsActive] = useState(true);

  const sessionTimeoutRef = useRef(DEFAULT_SESSION_TIMEOUT_MS);
  const warningBeforeRef = useRef(DEFAULT_WARNING_BEFORE_MS);
  const lastActivityRef = useRef(Date.now());
  const lastBroadcastRef = useRef(0);
  const loggingOutRef = useRef(false);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);

  const redirectToLogin = useCallback(() => {
    queryClient.clear();
    window.location.href = SESSION_EXPIRED_URL;
  }, []);

  const handleLogout = useCallback(async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    setShowWarning(false);
    setIsActive(false);

    broadcastChannelRef.current?.postMessage({ type: "logout" });

    try {
      await apiRequest("POST", "/api/logout");
    } catch {
      // The session may already be gone; the redirect below is what matters.
    }
    redirectToLogin();
  }, [redirectToLogin]);

  const markActivity = useCallback((timestamp = Date.now(), broadcast = true) => {
    if (!isAuthenticated || loggingOutRef.current) return;
    if (timestamp <= lastActivityRef.current) return;
    lastActivityRef.current = timestamp;
    setShowWarning(false);
    setIsActive(true);

    if (broadcast && timestamp - lastBroadcastRef.current >= BROADCAST_THROTTLE_MS) {
      lastBroadcastRef.current = timestamp;
      broadcastChannelRef.current?.postMessage({ type: "activity", timestamp });
    }
  }, [isAuthenticated]);

  const resetTimer = useCallback(() => markActivity(), [markActivity]);

  const handleStayLoggedIn = useCallback(async () => {
    try {
      const response = await apiRequest("POST", "/api/session/heartbeat");
      const data = await response.json();

      if (data.sessionTimeout) sessionTimeoutRef.current = data.sessionTimeout;
      if (data.warningBefore) warningBeforeRef.current = data.warningBefore;

      broadcastChannelRef.current?.postMessage({
        type: "extend",
        sessionTimeout: sessionTimeoutRef.current,
        warningBefore: warningBeforeRef.current,
      });
      markActivity();
    } catch {
      handleLogout();
    }
  }, [markActivity, handleLogout]);

  useEffect(() => {
    if (!isAuthenticated) {
      setShowWarning(false);
      return;
    }

    loggingOutRef.current = false;
    lastActivityRef.current = Date.now();

    try {
      broadcastChannelRef.current = new BroadcastChannel("session_timeout");
      broadcastChannelRef.current.onmessage = (event) => {
        const { type, timestamp, sessionTimeout, warningBefore } = event.data ?? {};
        if (type === "activity" && typeof timestamp === "number") {
          markActivity(timestamp, false);
        } else if (type === "extend") {
          if (sessionTimeout) sessionTimeoutRef.current = sessionTimeout;
          if (warningBefore) warningBeforeRef.current = warningBefore;
          markActivity(Date.now(), false);
        } else if (type === "logout") {
          loggingOutRef.current = true;
          redirectToLogin();
        }
      };
    } catch {
      // BroadcastChannel unsupported: each tab times out on its own.
    }

    const handleActivity = () => markActivity();
    const activityEvents = ["mousedown", "keydown", "touchstart", "wheel", "scroll"];
    activityEvents.forEach((event) => {
      window.addEventListener(event, handleActivity, { passive: true });
    });

    const unsubscribeMutation = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.mutation?.state.status === "success") {
        markActivity();
      }
    });

    // One deadline-based ticker: correct even when the tab was asleep and
    // timers were throttled, and it can only trigger logout once.
    const tick = () => {
      if (loggingOutRef.current) return;
      const remaining = sessionTimeoutRef.current - (Date.now() - lastActivityRef.current);
      if (remaining <= 0) {
        handleLogout();
      } else if (remaining <= warningBeforeRef.current) {
        setCountdown(remaining);
        setShowWarning(true);
      }
    };
    const intervalId = setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", tick);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", tick);
      activityEvents.forEach((event) => {
        window.removeEventListener(event, handleActivity);
      });
      unsubscribeMutation();
      broadcastChannelRef.current?.close();
      broadcastChannelRef.current = null;
    };
  }, [isAuthenticated, markActivity, handleLogout, redirectToLogin]);

  const formatCountdown = (ms: number) => {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  return (
    <SessionTimeoutContext.Provider value={{ resetTimer, isActive }}>
      {children}

      <Dialog open={showWarning} onOpenChange={() => {}}>
        <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-orange-500" />
              Session Timeout Warning
            </DialogTitle>
            <DialogDescription>
              You've been inactive for a while. For security, you'll be logged out soon.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center py-6">
            <div className="text-5xl font-bold text-orange-600 tabular-nums" aria-live="polite">
              {formatCountdown(countdown)}
            </div>
            <p className="text-sm text-foreground mt-2">
              until automatic logout
            </p>
          </div>

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={handleLogout}
              className="w-full sm:w-auto"
              data-testid="button-logout-now"
            >
              Log Out Now
            </Button>
            <Button
              onClick={handleStayLoggedIn}
              className="w-full sm:w-auto"
              data-testid="button-stay-logged-in"
            >
              Stay Logged In
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SessionTimeoutContext.Provider>
  );
}
