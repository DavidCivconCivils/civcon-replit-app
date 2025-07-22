import { useMutation, UseMutationOptions } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';

interface OptimisticMutationOptions<TData, TError, TVariables> extends UseMutationOptions<TData, TError, TVariables> {
  queryKey: string | string[];
  optimisticUpdate?: (oldData: any, variables: TVariables) => any;
  rollbackOnError?: boolean;
}

export function useOptimisticMutation<TData = unknown, TError = Error, TVariables = void>({
  queryKey,
  optimisticUpdate,
  rollbackOnError = true,
  ...mutationOptions
}: OptimisticMutationOptions<TData, TError, TVariables>) {
  return useMutation({
    ...mutationOptions,
    onMutate: async (variables) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] });

      // Snapshot the previous value
      const previousData = queryClient.getQueryData(Array.isArray(queryKey) ? queryKey : [queryKey]);

      // Optimistically update to the new value
      if (optimisticUpdate && previousData) {
        queryClient.setQueryData(
          Array.isArray(queryKey) ? queryKey : [queryKey], 
          optimisticUpdate(previousData, variables)
        );
      }

      // Call original onMutate if provided
      if (mutationOptions.onMutate) {
        const result = await mutationOptions.onMutate(variables);
        return { ...result, previousData };
      }

      return { previousData };
    },
    onError: (err, variables, context) => {
      // Rollback on error if enabled
      if (rollbackOnError && context?.previousData) {
        queryClient.setQueryData(
          Array.isArray(queryKey) ? queryKey : [queryKey],
          context.previousData
        );
      }

      // Call original onError if provided
      mutationOptions.onError?.(err, variables, context);
    },
    onSettled: (data, error, variables, context) => {
      // Always refetch after error or success
      queryClient.invalidateQueries({ queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] });

      // Call original onSettled if provided
      mutationOptions.onSettled?.(data, error, variables, context);
    },
  });
}