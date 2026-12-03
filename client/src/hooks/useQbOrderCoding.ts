// What the PO and requisition edit screens need from QuickBooks. `enabled` is false when
// QuickBooks isn't connected, the user can't code orders, or the order is for a
// subcontractor (those are never sent to QuickBooks).
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePermissions } from "@/hooks/usePermissions";
import type { ComboboxOption } from "@/components/ui/combobox";
import type { Project, Supplier } from "@shared/schema";
import { useQbActiveLists } from "@/hooks/useQbActiveLists";

interface QbOption { id: string; name: string }

const toOptions = (list: QbOption[] | undefined): ComboboxOption[] =>
  (list ?? []).map((o) => ({ value: o.id, label: o.name }));

export function useQbOrderCoding({ supplierId, projectId, active }: {
  supplierId: number | null | undefined;
  projectId: number | null | undefined;
  /** False while the screen isn't being edited, or for subcontractor orders */
  active: boolean;
}) {
  const { can } = usePermissions();
  const allowed = can("quickbooks.view") && (can("quickbooks.push") || can("quickbooks.manage"));
  const status = useQuery<{ connected: boolean }>({ queryKey: ["/api/quickbooks/status"], enabled: active && allowed });
  const enabled = active && allowed && status.data?.connected === true;

  const items = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/items"], enabled });
  const accounts = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/accounts"], enabled });
  const classes = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/classes"], enabled });
  const taxCodes = useQuery<QbOption[]>({ queryKey: ["/api/quickbooks/tax-codes"], enabled });
  const { data: suppliers } = useQuery<Supplier[]>({ queryKey: ["/api/suppliers"], enabled });
  const { data: project } = useQuery<Project>({ queryKey: [`/api/projects/${projectId}`], enabled: enabled && !!projectId });

  const { lists: activeLists } = useQbActiveLists(enabled);

  const supplier = suppliers?.find((s) => s.id === supplierId);
  const options = useMemo(() => ({
    items: toOptions(items.data),
    accounts: toOptions(accounts.data),
    classes: toOptions(classes.data),
    taxCodes: toOptions(taxCodes.data),
  }), [items.data, accounts.data, classes.data, taxCodes.data]);

  const lists = [items, accounts, classes, taxCodes];
  return {
    enabled,
    options,
    activeLists,
    loading: lists.some((q) => q.isLoading),
    failed: lists.some((q) => q.isError),
    supplier,
    // A project picked before project IDs were stored only has its QuickBooks name; it still sends.
    projectNeedsLink: !!project && !project.qbCustomerId && !project.qbprojref,
  };
}

export type QbOrderCoding = ReturnType<typeof useQbOrderCoding>;
