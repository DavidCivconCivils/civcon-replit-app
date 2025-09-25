import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

interface UseAutoRefreshOptions {
  queryKey: string | string[];
  interval?: number; // in milliseconds, default 30 seconds
  enabled?: boolean;
}

export function useAutoRefresh({ 
  queryKey, 
  interval = 15000, // 15 seconds for live updates
  enabled = true 
}: UseAutoRefreshOptions) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    const intervalId = setInterval(() => {
      // Only invalidate if data is stale to reduce unnecessary requests
      const query = queryClient.getQueryState(Array.isArray(queryKey) ? queryKey : [queryKey]);
      if (!query || Date.now() - (query.dataUpdatedAt || 0) > 10000) { // Only if older than 10 seconds
        queryClient.invalidateQueries({ 
          queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] 
        });
      }
    }, interval);

    return () => clearInterval(intervalId);
  }, [queryClient, queryKey, interval, enabled]);
}