import { QueryClient, QueryFunction } from "@tanstack/react-query";

// A 401 from these endpoints means "wrong credentials" or "not allowed", not an
// expired session, so the server's message must reach the user.
const AUTH_ENDPOINTS = ["/api/login", "/api/register", "/api/reset-password"];

function isAuthEndpoint(url: string): boolean {
  const path = url.split("?")[0];
  return AUTH_ENDPOINTS.some((endpoint) => path === endpoint || path.endsWith(endpoint));
}

let redirectingToLogin = false;

function handleSessionExpired(): void {
  if (redirectingToLogin) return;
  redirectingToLogin = true;
  queryClient.clear();
  window.location.href = "/login?session_expired=true";
}

// Errors keep the `${status}: ${body}` message format existing callers parse,
// plus a typed status for new code.
export class ApiError extends Error {
  constructor(public status: number, body: string) {
    super(`${status}: ${body}`);
    this.name = "ApiError";
  }
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new ApiError(res.status, text);
  }
}

// Turns `400: {"message":"..."}` into just the message for display.
export function formatApiError(error: unknown, fallback = "Something went wrong"): string {
  if (!(error instanceof Error)) return fallback;
  const match = error.message.match(/^\d{3}: (.*)$/s);
  if (!match) return error.message || fallback;
  const body = match[1];
  try {
    const parsed = JSON.parse(body);
    if (typeof parsed?.message === "string" && parsed.message) return parsed.message;
    if (typeof parsed?.error === "string" && parsed.error) return parsed.error;
    return fallback;
  } catch {
    return body.length > 200 || body.trimStart().startsWith("<") ? fallback : body;
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  if (res.status === 401 && !isAuthEndpoint(url)) {
    handleSessionExpired();
    throw new ApiError(401, JSON.stringify({ message: "Session expired" }));
  }

  await throwIfResNotOk(res);

  // A requisition or PO changed, so the "waiting for you" counts are out of date.
  if (method.toUpperCase() !== "GET" && /^\/api\/(requisitions|purchase-orders)([/?]|$)/.test(url)) {
    void queryClient.invalidateQueries({ queryKey: ["/api/outstanding"] });
  }
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey[0] as string, {
      credentials: "include",
    });

    if (res.status === 401) {
      if (unauthorizedBehavior === "returnNull") {
        return null;
      }
      handleSessionExpired();
      throw new ApiError(401, JSON.stringify({ message: "Session expired" }));
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false, // Disabled - show cached data instantly
      staleTime: 5 * 60 * 1000, // 5 minutes - data is fresh for 5 minutes
      gcTime: 30 * 60 * 1000, // 30 minutes - keep in memory for fast navigation
      retry: 1,
      retryDelay: 1000,
      refetchOnMount: false, // Disabled - use cached data for instant page loads
      refetchOnReconnect: true, // Refetch when connection is restored
    },
    mutations: {
      retry: false,
    },
  },
});
