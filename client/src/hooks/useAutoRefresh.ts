import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

interface UseAutoRefreshOptions {
  queryKey: string | string[];
  interval?: number; // in milliseconds, default 2 minutes
  staleTime?: number; // in milliseconds, default matches interval
  enabled?: boolean;
}

export function useAutoRefresh({ 
  queryKey, 
  interval = 2 * 60 * 1000, // 2 minutes - balanced refresh for minimal server load
  staleTime, // Custom staleness threshold - defaults to interval if not provided
  enabled = true 
}: UseAutoRefreshOptions) {
  const queryClient = useQueryClient();
  const [isTabVisible, setIsTabVisible] = useState(!document.hidden);
  
  // Use custom staleTime or default to interval for consistent behavior
  const freshnessThreshold = staleTime ?? interval;

  // Track tab visibility
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabVisible(!document.hidden);
      
      // When tab becomes visible, trigger a refresh if data is stale
      if (!document.hidden) {
        const query = queryClient.getQueryState(Array.isArray(queryKey) ? queryKey : [queryKey]);
        
        if (!query || Date.now() - (query.dataUpdatedAt || 0) > freshnessThreshold) {
          queryClient.invalidateQueries({ 
            queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] 
          });
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [queryClient, queryKey, freshnessThreshold]);

  // Background refresh - only when tab is visible and enabled
  useEffect(() => {
    if (!enabled || !isTabVisible) return;

    const intervalId = setInterval(() => {
      // Only invalidate if data is actually stale to reduce server load
      const query = queryClient.getQueryState(Array.isArray(queryKey) ? queryKey : [queryKey]);
      
      if (!query || Date.now() - (query.dataUpdatedAt || 0) > freshnessThreshold) {
        queryClient.invalidateQueries({ 
          queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] 
        });
      }
    }, interval);

    return () => clearInterval(intervalId);
  }, [queryClient, queryKey, interval, enabled, isTabVisible, freshnessThreshold]);
}