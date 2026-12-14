import { createContext, ReactNode, useContext, useEffect } from "react";
import {
  useQuery,
  useMutation,
  UseMutationResult,
} from "@tanstack/react-query";
import { User } from "@shared/schema";
import { apiRequest, queryClient, getQueryFn, formatApiError } from "../lib/queryClient";
import { useToast } from "@/hooks/use-toast";

type LoginData = {
  email: string;
  password: string;
  companyId?: number;
};

// Remembered per user so the login screen pre-selects the company that person
// used last time, without leaking one user's choice to the next on a shared PC.
const LAST_COMPANY_PREFIX = "civcon:lastCompanyId:";

function emailKey(email: string): string {
  const normalised = email.trim().toLowerCase();
  let hash = 5381;
  for (let i = 0; i < normalised.length; i++) {
    hash = ((hash << 5) + hash + normalised.charCodeAt(i)) >>> 0;
  }
  return LAST_COMPANY_PREFIX + hash.toString(36);
}

export function rememberLastCompany(email: string | null | undefined, companyId: number): void {
  if (!email) return;
  try {
    localStorage.removeItem("civcon:lastCompanyId");
    localStorage.setItem(emailKey(email), String(companyId));
  } catch {
    // Storage may be unavailable (private mode); the picker just won't pre-select.
  }
}

export function readLastCompany(email: string | null | undefined): number | undefined {
  if (!email) return undefined;
  try {
    const value = Number(localStorage.getItem(emailKey(email)));
    return Number.isInteger(value) && value > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

// The company the server says this session is working in. If it changes behind
// our back (e.g. access to the active company was removed), every cached list
// belongs to the wrong company, so start over.
let knownActiveCompanyId: number | null = null;

export function reportActiveCompany(companyId: number | null | undefined): void {
  if (!companyId) return;
  if (knownActiveCompanyId !== null && knownActiveCompanyId !== companyId) {
    knownActiveCompanyId = companyId;
    queryClient.clear();
    window.location.assign("/dashboard");
    return;
  }
  knownActiveCompanyId = companyId;
}

export function resetActiveCompany(): void {
  knownActiveCompanyId = null;
}

// The selected company belongs to the session, so it changes in every open tab at once.
// One channel both sends and listens: a channel never receives its own messages.
const companyChannel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("civcon:activeCompany");
if (companyChannel) companyChannel.onmessage = (event) => reportActiveCompany(Number(event.data));

/** Call after this tab switches company, so other tabs don't keep showing the old one. */
export function announceCompanySwitch(companyId: number): void {
  knownActiveCompanyId = companyId;
  companyChannel?.postMessage(companyId);
}

export type RegisterResult = { pendingApproval?: boolean; message?: string; id?: string };

type RegisterData = {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
};

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  error: Error | null;
  isAuthenticated: boolean;
  loginMutation: UseMutationResult<User, Error, LoginData>;
  logoutMutation: UseMutationResult<{ success: boolean }, Error, void>;
  registerMutation: UseMutationResult<RegisterResult, Error, RegisterData>;
};

export const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  
  const { 
    data: user, 
    isLoading, 
    error 
  } = useQuery<User | null>({
    queryKey: ["/api/user"],
    queryFn: getQueryFn({ on401: "returnNull" }), // Don't throw on 401, just return null
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: false,
    staleTime: 0, // Always check authentication status
    gcTime: 0, // Don't cache auth data
  });

  // Send a heartbeat every 20 seconds while authenticated to maintain online presence
  useEffect(() => {
    if (!user) return;
    const ping = () =>
      apiRequest("POST", "/api/session/heartbeat")
        .then((res) => res.json())
        .then((data) => reportActiveCompany(data?.activeCompanyId))
        .catch(() => {});
    ping(); // fire immediately on mount / login
    const id = setInterval(ping, 20_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") ping();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", ping);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", ping);
    };
  }, [user?.id]);

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginData) => {
      const res = await apiRequest("POST", "/api/login", credentials);
      return await res.json();
    },
    onSuccess: (user: User & { activeCompanyId?: number }) => {
      if (user.activeCompanyId) {
        rememberLastCompany(user.email, user.activeCompanyId);
        resetActiveCompany();
        reportActiveCompany(user.activeCompanyId);
      }
      queryClient.removeQueries({ queryKey: ["/api/companies/mine"] });
      queryClient.setQueryData(["/api/user"], user);
      toast({
        title: "Login successful",
        description: `Welcome back${user.firstName ? `, ${user.firstName}` : ""}!`,
      });
    },
    // The login page shows the server's message inline (wrong password,
    // inactive account awaiting approval, no company access).
  });

  // Self-registered accounts are created inactive and must be activated by an
  // administrator, so registering never signs the user in.
  const registerMutation = useMutation({
    mutationFn: async (data: RegisterData): Promise<RegisterResult> => {
      const res = await apiRequest("POST", "/api/register", data);
      return await res.json();
    },
    onSuccess: (result) => {
      toast({
        title: "Account created",
        description: result?.pendingApproval
          ? "An administrator must activate it before you can sign in."
          : result?.message || "You can now sign in.",
        duration: 8000,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Registration failed",
        description: formatApiError(error, "Could not create account"),
        variant: "destructive",
      });
    },
  });

  const finishLogout = () => {
    queryClient.setQueryData(["/api/user"], null);
    queryClient.clear();
    resetActiveCompany();
    window.location.href = "/";
  };

  const logoutMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/logout");
      return await response.json();
    },
    onSuccess: finishLogout,
    onError: finishLogout,
  });

  return (
    <AuthContext.Provider
      value={{
        user: user ?? null,
        isLoading,
        error,
        isAuthenticated: !!user,
        loginMutation,
        registerMutation,
        logoutMutation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}