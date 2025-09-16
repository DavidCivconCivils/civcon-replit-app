import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    
    // Handle 401 specifically - likely session expired after deployment
    if (res.status === 401) {
      console.log('Session expired, clearing cache and redirecting to login');
      // Clear all cached data
      queryClient.clear();
      // Force a hard refresh to login page with session expired flag
      window.location.href = '/login?session_expired=true';
      return;
    }
    
    throw new Error(`${res.status}: ${text}`);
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

  // Handle 401 errors (session expired after deployment)
  if (res.status === 401) {
    console.log('API request failed: Session expired after deployment');
    // Clear all cached data
    queryClient.clear();
    // Force redirect to login with session expired flag
    window.location.href = '/login?session_expired=true';
    throw new Error('Session expired');
  }

  await throwIfResNotOk(res);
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
      
      // Handle session expiry after deployment
      console.log('Query failed: Session expired after deployment');
      queryClient.clear();
      window.location.href = '/login?session_expired=true';
      throw new Error('Session expired');
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: 2 * 60 * 1000, // 2 minutes cache (reduced for better performance)
      gcTime: 3 * 60 * 1000, // 3 minutes garbage collection (reduced to free memory faster)
      retry: 1, // Single retry for failed requests
      retryDelay: 1000, // 1 second delay between retries
      // Additional performance optimizations
      refetchOnMount: false, // Don't automatically refetch on component mount
      refetchOnReconnect: false, // Don't refetch when connection is restored
    },
    mutations: {
      retry: false,
    },
  },
});
