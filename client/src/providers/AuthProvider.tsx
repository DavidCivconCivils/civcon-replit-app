import { createContext, ReactNode, useContext, useEffect } from "react";
import {
  useQuery,
  useMutation,
  UseMutationResult,
} from "@tanstack/react-query";
import { User } from "@shared/schema";
import { apiRequest, queryClient, getQueryFn } from "../lib/queryClient";
import { useToast } from "@/hooks/use-toast";

type LoginData = {
  email: string;
  password: string;
  companyId?: number;
};

// Remembered so the login screen pre-selects the company used last time.
export const LAST_COMPANY_KEY = "civcon:lastCompanyId";

// apiRequest errors look like `403: {"message":"..."}`; show just the message.
function readableError(error: Error): string {
  const match = error.message.match(/^\d{3}: (.*)$/s);
  if (match) {
    try {
      return JSON.parse(match[1]).message || match[1];
    } catch {
      return match[1];
    }
  }
  return error.message;
}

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
  registerMutation: UseMutationResult<User, Error, RegisterData>;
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

  // Send a heartbeat every 30 seconds while authenticated to maintain online presence
  useEffect(() => {
    if (!user) return;
    const ping = () => apiRequest("POST", "/api/session/heartbeat").catch(() => {});
    ping(); // fire immediately on mount / login
    const id = setInterval(ping, 60_000);
    return () => clearInterval(id);
  }, [user?.id]);

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginData) => {
      const res = await apiRequest("POST", "/api/login", credentials);
      return await res.json();
    },
    onSuccess: (user: User & { activeCompanyId?: number }) => {
      if (user.activeCompanyId) {
        try {
          localStorage.setItem(LAST_COMPANY_KEY, String(user.activeCompanyId));
        } catch {
          // Storage may be unavailable (private mode); the picker just won't pre-select.
        }
      }
      queryClient.removeQueries({ queryKey: ["/api/companies/mine"] });
      queryClient.setQueryData(["/api/user"], user);
      toast({
        title: "Login successful",
        description: `Welcome back${user.firstName ? `, ${user.firstName}` : ""}!`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Login failed",
        description: readableError(error) || "Invalid email or password",
        variant: "destructive",
      });
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (data: RegisterData) => {
      const res = await apiRequest("POST", "/api/register", data);
      return await res.json();
    },
    onSuccess: (user: User) => {
      queryClient.setQueryData(["/api/user"], user);
      toast({
        title: "Registration successful",
        description: `Welcome, ${user.firstName || user.email}!`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Registration failed",
        description: error.message || "Could not create account",
        variant: "destructive",
      });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      console.log("Starting logout process...");
      const response = await apiRequest("POST", "/api/logout");
      const result = await response.json();
      console.log("Logout API response:", result);
      return result;
    },
    onSuccess: (data) => {
      console.log("Logout successful, clearing cache and redirecting...");
      
      // Clear user data from the client-side cache
      queryClient.setQueryData(["/api/user"], null);
      
      // Force clear all queries in cache
      queryClient.clear();
      
      // Add a small delay to ensure cache clearing completes
      setTimeout(() => {
        console.log("Redirecting to login page...");
        // Force immediate redirect to homepage (login page)
        window.location.href = "/";
      }, 100);
      
      toast({
        title: "Logged out",
        description: "You have been logged out successfully.",
      });
    },
    onError: (error: Error) => {
      console.error("Logout error:", error);
      // Even on error, try to clear the user data and redirect
      queryClient.setQueryData(["/api/user"], null);
      queryClient.clear();
      
      setTimeout(() => {
        console.log("Redirecting after error...");
        window.location.href = "/";
      }, 100);
      
      toast({
        title: "Logout completed",
        description: "You have been logged out.",
      });
    },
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