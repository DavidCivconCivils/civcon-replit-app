import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

/** Server-side count of pending requisitions for a project (not just page 1). */
export function usePendingRequisitions(projectId: number) {
  return useQuery<number>({
    queryKey: ["/api/requisitions", "project-pending-count", projectId],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions?projectId=${projectId}&status=pending&pageSize=1`);
      const data = await res.json();
      return data?.totalCount ?? 0;
    },
    staleTime: 2 * 60 * 1000,
  });
}

/** Server-side count of all requisitions for a project. */
export function useTotalRequisitions(projectId: number) {
  return useQuery<number>({
    queryKey: ["/api/requisitions", "project-count", projectId],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions?projectId=${projectId}&pageSize=1`);
      const data = await res.json();
      return data?.totalCount ?? 0;
    },
  });
}
