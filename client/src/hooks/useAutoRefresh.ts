import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

interface UseAutoRefreshOptions {
  queryKey: string | string[];
  interval?: number; // in milliseconds, default 30 seconds
  enabled?: boolean;
}

export function useAutoRefresh({ 
  queryKey, 
  interval = 30000, 
  enabled = true 
}: UseAutoRefreshOptions) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    const intervalId = setInterval(() => {
      queryClient.invalidateQueries({ 
        queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] 
      });
    }, interval);

    return () => clearInterval(intervalId);
  }, [queryClient, queryKey, interval, enabled]);
}