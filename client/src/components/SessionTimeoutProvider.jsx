import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Clock } from "lucide-react";
const DEFAULT_SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const DEFAULT_WARNING_BEFORE_MS = 5 * 60 * 1000; // 5 minutes before timeout
const SessionTimeoutContext = createContext(null);
export function useSessionTimeout() {
    const context = useContext(SessionTimeoutContext);
    if (!context) {
        return { resetTimer: () => { }, isActive: true };
    }
    return context;
}
export function SessionTimeoutProvider({ children, isAuthenticated }) {
    const [, setLocation] = useLocation();
    const [showWarning, setShowWarning] = useState(false);
    const [countdown, setCountdown] = useState(DEFAULT_WARNING_BEFORE_MS);
    const [isActive, setIsActive] = useState(true);
    const sessionTimeoutRef = useRef(DEFAULT_SESSION_TIMEOUT_MS);
    const warningBeforeRef = useRef(DEFAULT_WARNING_BEFORE_MS);
    const lastActivityRef = useRef(Date.now());
    const warningTimerRef = useRef(null);
    const logoutTimerRef = useRef(null);
    const countdownIntervalRef = useRef(null);
    const broadcastChannelRef = useRef(null);
    const isResettingRef = useRef(false);
    const clearAllTimers = useCallback(() => {
        if (warningTimerRef.current) {
            clearTimeout(warningTimerRef.current);
            warningTimerRef.current = null;
        }
        if (logoutTimerRef.current) {
            clearTimeout(logoutTimerRef.current);
            logoutTimerRef.current = null;
        }
        if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
        }
    }, []);
    const handleLogout = useCallback(async () => {
        clearAllTimers();
        setShowWarning(false);
        setIsActive(false);
        if (broadcastChannelRef.current) {
            broadcastChannelRef.current.postMessage({ type: "logout" });
        }
        try {
            await apiRequest("POST", "/api/logout");
        }
        catch (error) {
            console.error("Error during logout:", error);
        }
        queryClient.clear();
        setLocation("/login?session_expired=true");
    }, [clearAllTimers, setLocation]);
    const startCountdown = useCallback(() => {
        setCountdown(warningBeforeRef.current);
        setShowWarning(true);
        if (broadcastChannelRef.current) {
            broadcastChannelRef.current.postMessage({ type: "warning", countdown: warningBeforeRef.current });
        }
        if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
        }
        countdownIntervalRef.current = setInterval(() => {
            setCountdown((prev) => {
                const newValue = prev - 1000;
                if (newValue <= 0) {
                    handleLogout();
                    return 0;
                }
                return newValue;
            });
        }, 1000);
        if (logoutTimerRef.current) {
            clearTimeout(logoutTimerRef.current);
        }
        logoutTimerRef.current = setTimeout(() => {
            handleLogout();
        }, warningBeforeRef.current);
    }, [handleLogout]);
    const resetTimer = useCallback(() => {
        if (!isAuthenticated || isResettingRef.current)
            return;
        isResettingRef.current = true;
        lastActivityRef.current = Date.now();
        setShowWarning(false);
        setIsActive(true);
        clearAllTimers();
        const warningAtMs = sessionTimeoutRef.current - warningBeforeRef.current;
        warningTimerRef.current = setTimeout(() => {
            startCountdown();
        }, warningAtMs);
        if (broadcastChannelRef.current) {
            broadcastChannelRef.current.postMessage({ type: "activity", timestamp: Date.now() });
        }
        setTimeout(() => {
            isResettingRef.current = false;
        }, 100);
    }, [isAuthenticated, clearAllTimers, startCountdown]);
    const handleStayLoggedIn = useCallback(async () => {
        setShowWarning(false);
        clearAllTimers();
        try {
            const response = await apiRequest("POST", "/api/session/heartbeat");
            const data = await response.json();
            if (data.sessionTimeout) {
                sessionTimeoutRef.current = data.sessionTimeout;
            }
            if (data.warningBefore) {
                warningBeforeRef.current = data.warningBefore;
            }
            if (broadcastChannelRef.current) {
                broadcastChannelRef.current.postMessage({
                    type: "extend",
                    sessionTimeout: sessionTimeoutRef.current,
                    warningBefore: warningBeforeRef.current
                });
            }
            resetTimer();
        }
        catch (error) {
            console.error("Failed to extend session:", error);
            handleLogout();
        }
    }, [clearAllTimers, resetTimer, handleLogout]);
    useEffect(() => {
        if (!isAuthenticated) {
            clearAllTimers();
            setShowWarning(false);
            return;
        }
        try {
            broadcastChannelRef.current = new BroadcastChannel("session_timeout");
            broadcastChannelRef.current.onmessage = (event) => {
                const { type, timestamp, countdown: newCountdown, sessionTimeout, warningBefore } = event.data;
                if (type === "activity") {
                    lastActivityRef.current = timestamp;
                    setShowWarning(false);
                    clearAllTimers();
                    const warningAtMs = sessionTimeoutRef.current - warningBeforeRef.current;
                    warningTimerRef.current = setTimeout(() => {
                        startCountdown();
                    }, warningAtMs);
                }
                else if (type === "warning") {
                    clearAllTimers();
                    setCountdown(newCountdown);
                    setShowWarning(true);
                    countdownIntervalRef.current = setInterval(() => {
                        setCountdown((prev) => {
                            const newValue = prev - 1000;
                            if (newValue <= 0) {
                                handleLogout();
                                return 0;
                            }
                            return newValue;
                        });
                    }, 1000);
                    logoutTimerRef.current = setTimeout(() => {
                        handleLogout();
                    }, newCountdown);
                }
                else if (type === "extend") {
                    if (sessionTimeout)
                        sessionTimeoutRef.current = sessionTimeout;
                    if (warningBefore)
                        warningBeforeRef.current = warningBefore;
                    setShowWarning(false);
                    clearAllTimers();
                    const warningAtMs = sessionTimeoutRef.current - warningBeforeRef.current;
                    warningTimerRef.current = setTimeout(() => {
                        startCountdown();
                    }, warningAtMs);
                }
                else if (type === "logout") {
                    clearAllTimers();
                    setShowWarning(false);
                    queryClient.clear();
                    setLocation("/login?session_expired=true");
                }
            };
        }
        catch (error) {
            console.warn("BroadcastChannel not supported:", error);
        }
        const handleActivity = () => {
            const now = Date.now();
            if (now - lastActivityRef.current > 1000) {
                resetTimer();
            }
        };
        const activityEvents = ["mousedown", "keydown", "touchstart", "scroll"];
        activityEvents.forEach((event) => {
            window.addEventListener(event, handleActivity, { passive: true });
        });
        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                const elapsed = Date.now() - lastActivityRef.current;
                if (elapsed >= sessionTimeoutRef.current) {
                    handleLogout();
                }
                else if (elapsed >= sessionTimeoutRef.current - warningBeforeRef.current) {
                    const remaining = sessionTimeoutRef.current - elapsed;
                    setCountdown(remaining);
                    setShowWarning(true);
                    if (countdownIntervalRef.current) {
                        clearInterval(countdownIntervalRef.current);
                    }
                    countdownIntervalRef.current = setInterval(() => {
                        setCountdown((prev) => {
                            const newValue = prev - 1000;
                            if (newValue <= 0) {
                                handleLogout();
                                return 0;
                            }
                            return newValue;
                        });
                    }, 1000);
                }
            }
        };
        document.addEventListener("visibilitychange", handleVisibilityChange);
        const unsubscribeQuery = queryClient.getQueryCache().subscribe((event) => {
            if (event.type === "updated" && event.query.state.status === "success") {
                const now = Date.now();
                if (now - lastActivityRef.current > 1000) {
                    resetTimer();
                }
            }
        });
        const unsubscribeMutation = queryClient.getMutationCache().subscribe((event) => {
            if (event.type === "updated" && event.mutation?.state.status === "success") {
                const now = Date.now();
                if (now - lastActivityRef.current > 1000) {
                    resetTimer();
                }
            }
        });
        resetTimer();
        return () => {
            clearAllTimers();
            activityEvents.forEach((event) => {
                window.removeEventListener(event, handleActivity);
            });
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            unsubscribeQuery();
            unsubscribeMutation();
            if (broadcastChannelRef.current) {
                broadcastChannelRef.current.close();
            }
        };
    }, [isAuthenticated, clearAllTimers, handleLogout, resetTimer, startCountdown, setLocation]);
    const formatCountdown = (ms) => {
        const totalSeconds = Math.max(0, Math.floor(ms / 1000));
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return `${minutes}:${seconds.toString().padStart(2, "0")}`;
    };
    return (<SessionTimeoutContext.Provider value={{ resetTimer, isActive }}>
      {children}
      
      <Dialog open={showWarning} onOpenChange={() => { }}>
        <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-orange-500"/>
              Session Timeout Warning
            </DialogTitle>
            <DialogDescription>
              You've been inactive for a while. For security, you'll be logged out soon.
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex flex-col items-center py-6">
            <div className="text-5xl font-bold text-orange-600 tabular-nums">
              {formatCountdown(countdown)}
            </div>
            <p className="text-sm text-neutral-text mt-2">
              until automatic logout
            </p>
          </div>
          
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={handleLogout} className="w-full sm:w-auto" data-testid="button-logout-now">
              Log Out Now
            </Button>
            <Button onClick={handleStayLoggedIn} className="w-full sm:w-auto" data-testid="button-stay-logged-in">
              Stay Logged In
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SessionTimeoutContext.Provider>);
}
