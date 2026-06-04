import { useMutation } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';
export function useOptimisticMutation({ queryKey, optimisticUpdate, rollbackOnError = true, onMutate: userOnMutate, onError: userOnError, onSettled: userOnSettled, ...mutationOptions }) {
    return useMutation({
        ...mutationOptions,
        onMutate: async (variables) => {
            // Cancel any outgoing refetches
            await queryClient.cancelQueries({ queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] });
            // Snapshot the previous value
            const previousData = queryClient.getQueryData(Array.isArray(queryKey) ? queryKey : [queryKey]);
            // Optimistically update to the new value
            if (optimisticUpdate && previousData) {
                queryClient.setQueryData(Array.isArray(queryKey) ? queryKey : [queryKey], optimisticUpdate(previousData, variables));
            }
            // Call original onMutate if provided
            if (userOnMutate) {
                const result = await userOnMutate(variables);
                return { ...result, previousData };
            }
            return { previousData };
        },
        onError: (err, variables, context) => {
            // Rollback on error if enabled
            if (rollbackOnError && context?.previousData) {
                queryClient.setQueryData(Array.isArray(queryKey) ? queryKey : [queryKey], context.previousData);
            }
            // Call original onError if provided
            userOnError?.(err, variables, context);
        },
        onSettled: (data, error, variables, context) => {
            // Always refetch after error or success
            queryClient.invalidateQueries({ queryKey: Array.isArray(queryKey) ? queryKey : [queryKey] });
            // Call original onSettled if provided
            userOnSettled?.(data, error, variables, context);
        },
    });
}
