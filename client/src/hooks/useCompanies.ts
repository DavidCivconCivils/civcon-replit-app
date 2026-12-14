import { useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { Company, CompanySummary } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { announceCompanySwitch, rememberLastCompany, reportActiveCompany } from "@/providers/AuthProvider";

export type MyCompanies = {
  companies: CompanySummary[];
  activeCompanyId: number | null;
  activeCompany: Company | null;
};

// The companies the signed-in user can work in, and the one they are working in now.
export function useCompanies() {
  const { isAuthenticated, user } = useAuth();
  const query = useQuery<MyCompanies>({
    queryKey: ["/api/companies/mine"],
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    reportActiveCompany(query.data?.activeCompanyId);
  }, [query.data?.activeCompanyId]);

  const switchMutation = useMutation({
    mutationFn: async (target: number | { companyId: number; path: string }) => {
      const companyId = typeof target === "number" ? target : target.companyId;
      const res = await apiRequest("POST", "/api/companies/switch", { companyId });
      return res.json();
    },
    onSuccess: (_data, target) => {
      const companyId = typeof target === "number" ? target : target.companyId;
      // Only paths inside the app (e.g. /awaiting-fc), never another site.
      const path = typeof target === "number" || !target.path.startsWith("/") || target.path.startsWith("//") ? "/dashboard" : target.path;
      rememberLastCompany(user?.email, companyId);
      announceCompanySwitch(companyId);
      // Every cached list belongs to the old company: drop it all and reload,
      // which also reconnects the live-update socket for the new company.
      queryClient.clear();
      window.location.assign(path);
    },
  });

  return {
    companies: query.data?.companies ?? [],
    activeCompanyId: query.data?.activeCompanyId ?? null,
    activeCompany: query.data?.activeCompany ?? null,
    isLoading: query.isLoading,
    switchCompany: (companyId: number, options?: Parameters<typeof switchMutation.mutate>[1]) => switchMutation.mutate(companyId, options),
    /** Switch company (if needed) and open a page there. */
    openInCompany: (companyId: number, path: string, options?: Parameters<typeof switchMutation.mutate>[1]) =>
      switchMutation.mutate({ companyId, path }, options),
    isSwitching: switchMutation.isPending,
    switchError: switchMutation.error,
  };
}
