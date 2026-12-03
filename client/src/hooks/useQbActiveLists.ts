// The ids currently active in QuickBooks, from the same lists the coding pickers use.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { QbActiveLists } from "@shared/qbReadiness";

interface QbOption { id: string; name: string }

const ids = (list: QbOption[] | undefined) => list && new Set(list.map((o) => o.id));

export function useQbActiveLists(enabled: boolean): { lists: QbActiveLists; settled: boolean } {
  const items = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/items"], enabled });
  const accounts = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/accounts"], enabled });
  const classes = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/classes"], enabled });
  const taxCodes = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/tax-codes"], enabled });

  const lists = useMemo<QbActiveLists>(
    () => ({ items: ids(items.data), accounts: ids(accounts.data), classes: ids(classes.data), taxCodes: ids(taxCodes.data) }),
    [items.data, accounts.data, classes.data, taxCodes.data],
  );
  // A list that failed is settled too: it just can't be checked.
  const settled = [items, accounts, classes, taxCodes].every((q) => q.isSuccess || q.isError);
  return { lists, settled };
}
