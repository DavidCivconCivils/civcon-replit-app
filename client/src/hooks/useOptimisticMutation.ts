import { useMutation, UseMutationOptions } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';

type OptimisticContext<TUserContext = unknown> = {
  previousData: unknown;
} & (TUserContext extends object ? TUserContext : {});

interface OptimisticMutationOptions<TData, TError, TVariables, TContext = unknown>
  extends UseMutationOptions<TData, TError, TVariables, TContext> {
  queryKey: string | string[];
  optimisticUpdate?: (oldData: any, variables: TVariables) => any;
  rollbackOnError?: boolean;
}

export function useOptimisticMutation<TData = unknown, TError = Error, TVariables = void, TContext = unknown>({
  queryKey,
  optimisticUpdate,
  rollbackOnError = true,
  onMutate: userOnMutate,
  onError: userOnError,
  onSettled: userOnSettled,
  onSuccess: userOnSuccess,
  ...mutationOptions
}: OptimisticMutationOptions<TData, TError, TVariables, TContext>) {
  return useMutation<TData, TError, TVariables, OptimisticContext<TContext>>({
    ...mutationOptions,
    onSuccess: userOnSuccess
      ? (data, variables, onMutateResult, ...rest) =>
          (userOnSuccess as (...args: any[]) => unknown)(data, variables, onMutateResult as TContext, ...rest)
      : undefined,
    onMutate: async (variables, ...rest) => {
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
      if (userOnMutate) {
        const result = await (userOnMutate as (...args: any[]) => any)(variables, ...rest);
        return { ...(result as object), previousData } as OptimisticContext<TContext>;
      }

      return { previousData } as OptimisticContext<TContext>;
    },
    onError: (err, variables, onMutateResult, ...rest) => {
      // Rollback on error if enabled
      if (rollbackOnError && onMutateResult?.previousData) {
        queryClient.setQueryData(
          Array.isArray(queryKey) ? queryKey : [queryKey],
          onMutateResult.previousData
        );
      }

      // Call original onError if provided
      (userOnError as ((...args: any[]) => void) | undefined)?.(err, variables, onMutateResult as TContext, ...rest);
    },
    onSettled: (data, error, variables, onMutateResult, ...rest) => {
      // Always refetch after error or success
      queryClient.invalidateQueries({ queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] });

      // Call original onSettled if provided
      (userOnSettled as ((...args: any[]) => void) | undefined)?.(data, error, variables, onMutateResult as TContext, ...rest);
    },
  });
}