import { Supplier } from "@shared/schema";

export type SupplierWithCreator = Supplier & {
  createdBy?: { id: string; firstName: string; lastName: string; email: string } | null;
};

export const SUPPLIER_FILTERS = ['Recently added', 'Active', 'Archived'];

export function filterSuppliers(suppliers: SupplierWithCreator[] | undefined, activeFilters: string[]) {
  if (!suppliers) return [];

  let filtered = [...suppliers];

  activeFilters.forEach(filter => {
    if (filter === 'Recently added') {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      filtered = filtered.filter(s => {
        const createdAt = s.createdAt ? new Date(s.createdAt) : null;
        return createdAt && createdAt >= sevenDaysAgo;
      });
    } else if (filter === 'Active') {
      filtered = filtered.filter(s => s.status === 'active');
    } else if (filter === 'Archived') {
      filtered = filtered.filter(s => s.status === 'inactive');
    }
  });

  return filtered;
}

export function sortSuppliers(
  suppliers: SupplierWithCreator[],
  sortField: string,
  sortDirection: 'asc' | 'desc',
) {
  return [...suppliers].sort((a, b) => {
    let aValue: any;
    let bValue: any;

    if (sortField === 'dateAdded') {
      aValue = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      bValue = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    } else if (sortField === 'status') {
      aValue = a.status || 'active';
      bValue = b.status || 'active';
    } else {
      aValue = a[sortField as keyof Supplier];
      bValue = b[sortField as keyof Supplier];
    }

    if (aValue == null && bValue == null) return 0;
    if (aValue == null) return sortDirection === 'asc' ? 1 : -1;
    if (bValue == null) return sortDirection === 'asc' ? -1 : 1;

    if (typeof aValue === 'string') aValue = aValue.toLowerCase();
    if (typeof bValue === 'string') bValue = bValue.toLowerCase();

    if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
    if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });
}

export function isRecentlyAdded(createdAt: Date | string | null | undefined) {
  if (!createdAt) return false;
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  return new Date(createdAt) >= sevenDaysAgo;
}

export function getStatusConfig(supplier: SupplierWithCreator) {
  if (isRecentlyAdded(supplier.createdAt)) {
    return { label: 'Added recently', variant: 'outline' as const, className: 'border-blue-200 text-blue-700 bg-blue-50' };
  }
  if (supplier.status === 'inactive') {
    return { label: 'Archived', variant: 'secondary' as const, className: 'border-border text-muted-foreground bg-muted' };
  }
  return { label: 'Active', variant: 'default' as const, className: 'border-green-200 text-green-700 bg-green-50' };
}

export interface SupplierEmailEditing {
  editingEmailId: number | null;
  editingEmailValue: string;
  setEditingEmailValue: (value: string) => void;
  emailInputRef: React.RefObject<HTMLInputElement>;
  onEmailEditStart: (supplier: SupplierWithCreator) => void;
  onEmailSave: (supplierId: number) => void;
  onEmailCancel: () => void;
  onEmailKeyDown: (e: React.KeyboardEvent, supplierId: number) => void;
}
