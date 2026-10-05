import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { isGrantedByDefault } from "@shared/permissions";

interface MyPermissions {
  role: string;
  permissions: string[];
}

/**
 * The signed-in user's permissions, as enforced by the server (see Settings > Roles & permissions).
 * Use `can("purchase_orders.create")` to show or hide UI. The server still enforces every action,
 * so this only controls what is offered.
 */
export function usePermissions() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery<MyPermissions>({
    queryKey: ["/api/permissions/me"],
    enabled: !!user,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true, // pick up a role change made by an administrator
  });

  const granted = useMemo(() => new Set(data?.permissions ?? []), [data]);

  const can = useCallback(
    (key: string) => {
      if (!user) return false;
      // Until the list arrives, fall back to the defaults so the UI does not flash empty.
      if (!data) return isGrantedByDefault(user.role, key);
      return granted.has(key);
    },
    [user, data, granted],
  );

  const canAny = useCallback((...keys: string[]) => keys.some((key) => can(key)), [can]);

  return { can, canAny, isLoading };
}
