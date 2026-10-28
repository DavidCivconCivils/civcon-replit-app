import { useMutation, useQuery } from "@tanstack/react-query";
import type { Company, CompanySummary } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { LAST_COMPANY_KEY } from "@/providers/AuthProvider";

export type MyCompanies = {
  companies: CompanySummary[];
  activeCompanyId: number | null;
  activeCompany: Company | null;
};

// The companies the signed-in user can work in, and the one they are working in now.
export function useCompanies() {
  const { isAuthenticated } = useAuth();
  const query = useQuery<MyCompanies>({
    queryKey: ["/api/companies/mine"],
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });

  const switchMutation = useMutation({
    mutationFn: async (companyId: number) => {
      const res = await apiRequest("POST", "/api/companies/switch", { companyId });
      return res.json();
    },
    onSuccess: (_data, companyId) => {
      try {
        localStorage.setItem(LAST_COMPANY_KEY, String(companyId));
      } catch {
        // Storage unavailable — only the login pre-selection is lost.
      }
      // Every cached list belongs to the old company: drop it all and reload,
      // which also reconnects the live-update socket for the new company.
      queryClient.clear();
      window.location.assign("/dashboard");
    },
  });

  return {
    companies: query.data?.companies ?? [],
    activeCompanyId: query.data?.activeCompanyId ?? null,
    activeCompany: query.data?.activeCompany ?? null,
    isLoading: query.isLoading,
    switchCompany: switchMutation.mutate,
    isSwitching: switchMutation.isPending,
    switchError: switchMutation.error,
  };
}
