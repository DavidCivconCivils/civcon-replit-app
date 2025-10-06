import { QueryClient, QueryFunction } from "@tanstack/react-query";
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { persistQueryClient } from '@tanstack/react-query-persist-client';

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
      refetchOnWindowFocus: false, // Disabled - show cached data instantly
      staleTime: 5 * 60 * 1000, // 5 minutes - balance between freshness and performance
      gcTime: 30 * 60 * 1000, // 30 minutes - keep cached data for fast navigation
      retry: 1,
      retryDelay: 1000,
      refetchOnMount: false, // Disabled - instant page loads with cached data
      refetchOnReconnect: true, // Still refetch when connection is restored
    },
    mutations: {
      retry: false,
    },
  },
});

// Configure localStorage persistence for instant page loads
const localStoragePersister = createSyncStoragePersister({
  storage: window.localStorage,
  key: 'CIVCON_QUERY_CACHE',
  serialize: JSON.stringify,
  deserialize: JSON.parse,
});

// Persist query client cache to localStorage
persistQueryClient({
  queryClient,
  persister: localStoragePersister,
  maxAge: 1000 * 60 * 60 * 24, // 24 hours - cache persists across sessions
  buster: 'v1', // Increment to invalidate all cached data on breaking changes
});
