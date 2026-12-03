// What still stops this requisition's order going to QuickBooks, from data the approval dialog
// already loads. Same rule as the server's block (shared/qbReadiness). Nothing is required
// while QuickBooks isn't connected.
import { useQuery } from "@tanstack/react-query";
import type { Project, Requisition, RequisitionItem, Supplier } from "@shared/schema";
import { qbReadiness, type QbReadiness } from "@shared/qbReadiness";
import { useQbActiveLists } from "@/hooks/useQbActiveLists";
import type { ItemCoding } from "@/components/requisitions/ItemCodingTable";

const NOTHING: QbReadiness = { blocking: [], warnings: [] };

export function useQbReadiness(requisition: Requisition | undefined, itemCoding: ItemCoding[], enabled: boolean) {
  const { data: status } = useQuery<{ connected: boolean }>({ queryKey: ["/api/quickbooks/status"], enabled });
  const connected = enabled && status?.connected === true;
  const requisitionId = requisition?.id;

  const { data: suppliers } = useQuery<Supplier[]>({ queryKey: ["/api/suppliers"], enabled: connected && !!requisition?.supplierId });
  const { data: project } = useQuery<Project>({ queryKey: [`/api/projects/${requisition?.projectId}`], enabled: connected && !!requisition?.projectId });
  const { data: items } = useQuery<RequisitionItem[]>({ queryKey: [`/api/requisitions/${requisitionId}/items`], enabled: connected && !!requisitionId });

  const { lists, settled } = useQbActiveLists(connected);

  // Still loading: don't claim it's ready, don't show a list yet
  const loading = connected && (!project || !items || (!!requisition?.supplierId && !suppliers) || !settled);
  if (!connected || !requisition) return { connected, loading: false, readiness: NOTHING, ready: true };
  if (loading) return { connected, loading: true, readiness: NOTHING, ready: false };

  const supplier = suppliers?.find((s) => s.id === requisition.supplierId);
  const submitted = new Map(itemCoding.map((c) => [c.itemId, c]));
  const readiness = qbReadiness({
    supplierName: supplier?.name ?? null,
    vendorId: requisition.qbVendorId || supplier?.qbVendorId || null,
    projectName: project?.name ?? null,
    projectQbCustomerId: project?.qbCustomerId ?? null,
    lines: (items ?? []).map((i) => submitted.get(i.id) ?? i),
    lists,
  });
  return { connected, loading: false, readiness, ready: readiness.blocking.length === 0 };
}
