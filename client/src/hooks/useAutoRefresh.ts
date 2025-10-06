import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

interface UseAutoRefreshOptions {
  queryKey: string | string[];
  interval?: number; // in milliseconds, default 2 minutes
  enabled?: boolean;
}

export function useAutoRefresh({ 
  queryKey, 
  interval = 2 * 60 * 1000, // 2 minutes - balanced refresh for minimal server load
  enabled = true 
}: UseAutoRefreshOptions) {
  const queryClient = useQueryClient();
  const [isTabVisible, setIsTabVisible] = useState(!document.hidden);

  // Track tab visibility
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabVisible(!document.hidden);
      
      // When tab becomes visible, trigger a refresh if data is stale
      if (!document.hidden) {
        const query = queryClient.getQueryState(Array.isArray(queryKey) ? queryKey : [queryKey]);
        const staleTime = 5 * 60 * 1000; // 5 minutes
        
        if (!query || Date.now() - (query.dataUpdatedAt || 0) > staleTime) {
          queryClient.invalidateQueries({ 
            queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] 
          });
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [queryClient, queryKey]);

  // Background refresh - only when tab is visible and enabled
  useEffect(() => {
    if (!enabled || !isTabVisible) return;

    const intervalId = setInterval(() => {
      // Only invalidate if data is actually stale to reduce server load
      const query = queryClient.getQueryState(Array.isArray(queryKey) ? queryKey : [queryKey]);
      const staleTime = 5 * 60 * 1000; // 5 minutes
      
      if (!query || Date.now() - (query.dataUpdatedAt || 0) > staleTime) {
        queryClient.invalidateQueries({ 
          queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] 
        });
      }
    }, interval);

    return () => clearInterval(intervalId);
  }, [queryClient, queryKey, interval, enabled, isTabVisible]);
}