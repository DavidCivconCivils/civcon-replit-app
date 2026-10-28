import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { SupplierItem, isProjectClosedForOrdering } from "@shared/schema";
import { ComplianceStatus, FormValues, RequisitionType } from "./requisitionFormSchema";

interface UseRequisitionFormDataArgs {
  requisitionType: RequisitionType;
  watchedProjectId: number | undefined;
  watchedSupplierId: FormValues["supplierId"];
  watchedSubcontractorId: number | undefined;
}

export function useRequisitionFormData({
  requisitionType,
  watchedProjectId,
  watchedSupplierId,
  watchedSubcontractorId,
}: UseRequisitionFormDataArgs) {
  const [supplierItems, setSupplierItems] = useState<SupplierItem[]>([]);

  const { data: projects = [] } = useQuery<any[]>({
    queryKey: ['/api/projects'],
  });

  const { data: suppliers = [] } = useQuery<any[]>({
    queryKey: ['/api/suppliers'],
  });

  const { data: subcontractors = [] } = useQuery<any[]>({
    queryKey: ['/api/subcontractors'],
    enabled: requisitionType === 'subcontractor',
  });

  const { data: complianceStatus } = useQuery<ComplianceStatus | null>({
    queryKey: ['/api/subcontractors', watchedSubcontractorId, 'compliance'],
    queryFn: async () => {
      if (!watchedSubcontractorId) return null;
      const response = await fetch(`/api/subcontractors/${watchedSubcontractorId}/compliance`);
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!watchedSubcontractorId && requisitionType === 'subcontractor',
  });

  // Preferred suppliers for the selected project
  const { data: preferredSuppliers = [] } = useQuery<any[]>({
    queryKey: [`/api/projects/${watchedProjectId}/preferred-suppliers`],
    enabled: !!watchedProjectId,
  });

  const { data: supplierDepots = [] } = useQuery({
    queryKey: ['/api/suppliers', watchedSupplierId, 'depots'],
    queryFn: async () => {
      if (!watchedSupplierId) return [];
      const response = await fetch(`/api/suppliers/${watchedSupplierId}/depots`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!watchedSupplierId,
  });

  const { data: projectDeliveryAddresses = [] } = useQuery({
    queryKey: [`/api/projects/${watchedProjectId}/delivery-addresses`],
    queryFn: async () => {
      if (!watchedProjectId) return [];
      const response = await fetch(`/api/projects/${watchedProjectId}/delivery-addresses`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!watchedProjectId,
    staleTime: 5 * 60 * 1000, // 5 minutes - delivery addresses rarely change
    gcTime: 15 * 60 * 1000, // 15 minutes in memory
  });

  const { data: fetchedSupplierItems = [] } = useQuery({
    queryKey: ['/api/suppliers', watchedSupplierId, 'items'],
    queryFn: async () => {
      if (!watchedSupplierId) return [];
      const response = await fetch(`/api/suppliers/${watchedSupplierId}/items`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!watchedSupplierId,
    staleTime: 5 * 60 * 1000, // 5 minutes - supplier catalogs don't change frequently
    gcTime: 15 * 60 * 1000, // 15 minutes in memory
  });

  useEffect(() => {
    setSupplierItems(fetchedSupplierItems);
  }, [fetchedSupplierItems]);

  // Sort projects numerically by contract number
  const sortedProjects = useMemo(() => {
    return [...projects]
      // Completed projects can't be ordered against. Keep an already-selected one
      // visible so editing an existing requisition doesn't blank the field.
      .filter(p => !isProjectClosedForOrdering(p.status) || p.id === watchedProjectId)
      .sort((a, b) => {
        const aNum = parseInt(a.contractNumber?.replace(/\D/g, '') || '0');
        const bNum = parseInt(b.contractNumber?.replace(/\D/g, '') || '0');
        return aNum - bNum;
      });
  }, [projects, watchedProjectId]);

  // Only show preferred suppliers for the selected project, sorted by name
  const filteredSuppliers = useMemo(() => {
    let suppliersToShow = suppliers;

    if (watchedProjectId && preferredSuppliers.length > 0) {
      const enabledPreferredSupplierIds = preferredSuppliers
        .filter(ps => ps.isEnabled)
        .map(ps => ps.supplier.id);

      suppliersToShow = suppliers.filter(s => enabledPreferredSupplierIds.includes(s.id));
    }

    return [...suppliersToShow].sort((a, b) => a.name.localeCompare(b.name));
  }, [suppliers, preferredSuppliers, watchedProjectId]);

  const sortedSupplierDepots = useMemo(() => {
    return [...(supplierDepots || [])].sort((a, b) => a.name.localeCompare(b.name));
  }, [supplierDepots]);

  return {
    projects,
    suppliers,
    subcontractors,
    complianceStatus,
    preferredSuppliers,
    supplierDepots,
    sortedSupplierDepots,
    projectDeliveryAddresses,
    supplierItems,
    setSupplierItems,
    sortedProjects,
    filteredSuppliers,
  };
}
