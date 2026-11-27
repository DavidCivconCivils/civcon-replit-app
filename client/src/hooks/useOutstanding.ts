import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import type { OutstandingItem, OutstandingSummary, StageKey } from "@shared/outstanding";
import { useAuth } from "@/hooks/useAuth";
import { useCompanies } from "@/hooks/useCompanies";

/** What's waiting for the signed-in user, per company and stage. Refreshes every minute. */
export function useOutstanding() {
  const { isAuthenticated } = useAuth();
  const query = useQuery<OutstandingSummary>({
    queryKey: ["/api/outstanding"],
    enabled: isAuthenticated,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });
  const { activeCompanyId } = useCompanies();
  const companies = query.data?.companies ?? [];
  const here = companies.find((c) => c.companyId === activeCompanyId);
  const elsewhere = companies.filter((c) => c.companyId !== activeCompanyId);
  const countHere = (stage: StageKey) => Math.max(0, here?.stages[stage]?.count ?? 0);
  const countElsewhere = (stage: StageKey) => Math.max(0, elsewhere.reduce((n, c) => n + (c.stages[stage]?.count ?? 0), 0));
  return {
    ...query,
    stages: query.data?.stages ?? [],
    companies,
    here,
    elsewhere,
    totalElsewhere: Math.max(0, elsewhere.reduce((n, c) => n + c.total, 0)),
    countHere,
    countElsewhere,
  };
}

/** Every outstanding item for the My work queue. */
export function useOutstandingItems() {
  const { isAuthenticated } = useAuth();
  return useQuery<OutstandingSummary & { items: OutstandingItem[] }>({
    queryKey: ["/api/outstanding", "items"],
    queryFn: async () => {
      const res = await fetch("/api/outstanding/items", { credentials: "include" });
      if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
      return res.json();
    },
    enabled: isAuthenticated,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

/** Opens a page in a company: straight there if it's the current one, else switches first. */
export function useOpenInCompany() {
  const [, setLocation] = useLocation();
  const { activeCompanyId, openInCompany, isSwitching } = useCompanies();
  const open = (companyId: number, path: string) => {
    if (companyId === activeCompanyId) setLocation(path);
    else openInCompany(companyId, path);
  };
  return { open, isSwitching };
}
