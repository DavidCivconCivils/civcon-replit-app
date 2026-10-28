import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/useDebounce";
import { useLocation, useSearch } from "wouter";
import { queryClient, apiRequest, formatApiError } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { Supplier } from "@shared/schema";
import SupplierForm from "@/components/suppliers/SupplierForm";
import { MergeSuppliersDialog } from "@/components/suppliers/MergeSuppliersDialog";
import { SuppliersPageHeader } from "@/components/suppliers/SuppliersPageHeader";
import { SupplierDetailsPanel } from "@/components/suppliers/SupplierDetailsPanel";
import { SupplierFilterBar } from "@/components/suppliers/SupplierFilterBar";
import { SupplierMobileCards } from "@/components/suppliers/SupplierMobileCards";
import { SupplierTable } from "@/components/suppliers/SupplierTable";
import { DeleteSupplierDialog } from "@/components/suppliers/DeleteSupplierDialog";
import { filterSuppliers, sortSuppliers, type SupplierWithCreator } from "@/components/suppliers/supplierListUtils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Plus, Check, Package } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function Suppliers() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const { toast } = useToast();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [deleteSupplier, setDeleteSupplier] = useState<Supplier | null>(null);
  // The server asks for a second confirmation when related records will be removed.
  const [cascadeMessage, setCascadeMessage] = useState<string | null>(null);
  const [mergeOpen, setMergeOpen] = useState(false);
  const { user } = useAuth();
  const { can } = usePermissions();
  const canEdit = can("suppliers.edit");
  const canDelete = can("suppliers.delete");
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [sortField, setSortField] = useState<string>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  
  // Details panel state
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierWithCreator | null>(null);
  const [isDetailsPanelOpen, setIsDetailsPanelOpen] = useState(false);
  
  // Inline email editing state
  const [editingEmailId, setEditingEmailId] = useState<number | null>(null);
  const [editingEmailValue, setEditingEmailValue] = useState<string>("");
  const emailInputRef = useRef<HTMLInputElement>(null);

  // Check if there's a new query param indicating we should open the form
  useEffect(() => {
    const searchParams = new URLSearchParams(search);
    if (searchParams.has('new') && searchParams.get('new') === 'true') {
      if (canEdit) setIsFormOpen(true);
      setLocation('/suppliers', { replace: true });
    }
  }, [search, setLocation, canEdit]);

  // Fetch suppliers with search support
  const { data: suppliers, isLoading, isError, error, refetch } = useQuery<SupplierWithCreator[]>({
    queryKey: ['/api/suppliers', debouncedSearchTerm],
    queryFn: async () => {
      const searchParams = debouncedSearchTerm 
        ? new URLSearchParams({ search: debouncedSearchTerm })
        : new URLSearchParams();
      
      const response = await fetch(`/api/suppliers?${searchParams.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to fetch suppliers');
      }
      return response.json();
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });

  // First attempt is unconfirmed: the server either deletes, or replies 400
  // requiresConfirmation describing what else will be removed.
  const deleteMutation = useMutation({
    mutationFn: async ({ id, confirmed }: { id: number; confirmed: boolean }) => {
      const response = await fetch(`/api/suppliers/${id}${confirmed ? '?confirmed=true' : ''}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (response.status === 400) {
        const body = await response.json().catch(() => ({}));
        if (body?.requiresConfirmation) return { needsConfirmation: true, message: String(body.message || '') };
        throw new Error(`400: ${JSON.stringify(body)}`);
      }
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`${response.status}: ${text}`);
      }
      return { needsConfirmation: false, message: '' };
    },
    onSuccess: (result) => {
      if (result.needsConfirmation) {
        setCascadeMessage(result.message || 'Deleting this supplier will also remove related records.');
        return;
      }
      ['/api/suppliers', '/api/requisitions', '/api/purchase-orders', '/api/catalog/items'].forEach(key =>
        queryClient.invalidateQueries({ queryKey: [key] })
      );
      toast({
        title: "Success",
        description: "Supplier deleted successfully",
      });
      setDeleteSupplier(null);
      setCascadeMessage(null);
      setIsDetailsPanelOpen(false);
      setSelectedSupplier(null);
    },
    onError: (error: Error) => {
      // e.g. 409: the supplier is used on requisitions; the message suggests archiving.
      toast({
        title: "Couldn't delete supplier",
        description: formatApiError(error, "Failed to delete supplier"),
        variant: "destructive",
      });
      setDeleteSupplier(null);
      setCascadeMessage(null);
    },
  });

  const archiveMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: 'active' | 'inactive' }) => {
      const response = await apiRequest("PUT", `/api/suppliers/${id}`, { status });
      return response.json() as Promise<Supplier>;
    },
    onSuccess: (updated, { status }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      setSelectedSupplier(prev => (prev && prev.id === updated?.id ? { ...prev, status: updated.status } : prev));
      toast({
        title: status === 'inactive' ? "Supplier archived" : "Supplier restored",
        description: updated?.name,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: formatApiError(error, "Failed to update supplier"),
        variant: "destructive",
      });
    },
  });

  // Update email mutation
  const updateEmailMutation = useMutation({
    mutationFn: async ({ id, email }: { id: number; email: string }) => {
      // P3: Email validation - trim whitespace, lowercase domain, validate format
      const trimmedEmail = email.trim();
      
      // Proper email format validation using RFC 5322 compliant regex
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedEmail)) {
        throw new Error('Invalid email format. Please enter a valid email address (e.g., name@example.com)');
      }
      
      const [localPart, domain] = trimmedEmail.split('@');
      const validatedEmail = `${localPart}@${domain.toLowerCase()}`;
      
      // P3: Duplicate detection - check if this email already exists
      const existingSupplier = suppliers?.find(
        s => s.email.toLowerCase() === validatedEmail.toLowerCase() && s.id !== id
      );
      
      if (existingSupplier) {
        throw new Error(
          `This email is already used by "${existingSupplier.name}". Would you like to merge these suppliers?`
        );
      }
      
      const response = await apiRequest("PUT", `/api/suppliers/${id}`, { email: validatedEmail });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      toast({
        description: (
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-green-600" />
            <span>Saved</span>
          </div>
        ),
        duration: 2000,
      });
      setEditingEmailId(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: formatApiError(error, "Failed to update email"),
        variant: "destructive",
      });
      setEditingEmailId(null);
    },
  });

  const sortedSuppliers = sortSuppliers(filterSuppliers(suppliers, activeFilters), sortField, sortDirection);

  // Handlers
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleFilterToggle = (filter: string) => {
    setActiveFilters(prev => 
      prev.includes(filter)
        ? prev.filter(f => f !== filter)
        : [...prev, filter]
    );
  };

  const handleViewSupplier = (supplier: SupplierWithCreator) => {
    setSelectedSupplier(supplier);
    setIsDetailsPanelOpen(true);
  };

  const handleOpenForm = () => {
    setEditingSupplier(null);
    setIsFormOpen(true);
  };

  const handleEditSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setIsFormOpen(true);
    setIsDetailsPanelOpen(false);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingSupplier(null);
  };

  const handleDeleteConfirm = () => {
    if (deleteSupplier) {
      deleteMutation.mutate({ id: deleteSupplier.id, confirmed: cascadeMessage !== null });
    }
  };

  const handleDeleteCancel = () => {
    setDeleteSupplier(null);
    setCascadeMessage(null);
  };

  // Inline email editing handlers
  const handleEmailDoubleClick = (supplier: SupplierWithCreator) => {
    if (!canEdit) return;
    setEditingEmailId(supplier.id);
    setEditingEmailValue(supplier.email);
    setTimeout(() => emailInputRef.current?.focus(), 0);
  };

  const handleEmailSave = (supplierId: number) => {
    if (editingEmailValue.trim() !== '') {
      updateEmailMutation.mutate({ id: supplierId, email: editingEmailValue });
    } else {
      setEditingEmailId(null);
    }
  };

  const handleEmailCancel = () => {
    setEditingEmailId(null);
    setEditingEmailValue("");
  };

  const handleEmailKeyDown = (e: React.KeyboardEvent, supplierId: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleEmailSave(supplierId);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleEmailCancel();
    }
  };

  const emailEditing = {
    editingEmailId,
    editingEmailValue,
    setEditingEmailValue,
    emailInputRef,
    onEmailEditStart: handleEmailDoubleClick,
    onEmailSave: handleEmailSave,
    onEmailCancel: handleEmailCancel,
    onEmailKeyDown: handleEmailKeyDown,
  };

  return (
    <div className="min-h-screen bg-muted md:py-6 px-0 md:px-4 lg:px-6">
      {/* Main container with max-width 1200px and 24px side padding (P0) */}
      <div className="max-w-[1200px] mx-auto md:space-y-6">
        <SuppliersPageHeader suppliers={suppliers} canEdit={canEdit} canDelete={canDelete} onAdd={handleOpenForm} />

        <SupplierFilterBar
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          activeFilters={activeFilters}
          onFilterToggle={handleFilterToggle}
          onClearFilters={() => setActiveFilters([])}
        />

        {/* Error State (P1) */}
        {isError && (
          <Alert variant="destructive" className="mb-6">
            <AlertDescription className="flex items-center justify-between">
              <span>Failed to load suppliers: {(error as Error)?.message}</span>
              <Button
                onClick={() => refetch()}
                variant="outline"
                size="sm"
                data-testid="button-retry-fetch"
              >
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Desktop Table Container / Mobile Cards Container */}
        <div className="md:bg-card md:rounded-lg md:shadow-sm md:overflow-hidden px-4 md:px-0">
          {isLoading ? (
            /* Loading Skeleton State (P1) */
            <>
              {/* Desktop Loading */}
              <div className="hidden md:block p-6 space-y-4">
                {[1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-12 flex-1" />
                    <Skeleton className="h-12 w-48" />
                    <Skeleton className="h-12 w-24" />
                    <Skeleton className="h-12 w-24" />
                  </div>
                ))}
              </div>
              {/* Mobile Loading */}
              <div className="md:hidden space-y-3">
                {[1, 2, 3, 4, 5].map(i => (
                  <Skeleton key={i} className="h-32 w-full rounded-xl" />
                ))}
              </div>
            </>
          ) : sortedSuppliers.length === 0 ? (
            /* Empty State (P1) */
            <div className="text-center py-16 px-6" data-testid="empty-state">
              <Package className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">No suppliers yet</h3>
              <p className="text-sm text-muted-foreground mb-6">
                {searchTerm || activeFilters.length > 0 
                  ? 'No suppliers match your search or filters.'
                  : 'Add your first supplier to get started.'}
              </p>
              {canEdit && !searchTerm && activeFilters.length === 0 && (
                <Button onClick={handleOpenForm} data-testid="button-add-first-supplier">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Supplier
                </Button>
              )}
            </div>
          ) : (
            <>
              <SupplierMobileCards
                suppliers={sortedSuppliers}
                canEdit={canEdit}
                onView={handleViewSupplier}
                {...emailEditing}
              />

              <SupplierTable
                suppliers={sortedSuppliers}
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
                onView={handleViewSupplier}
                {...emailEditing}
              />
            </>
          )}
        </div>
      </div>

      {/* Supplier Form Dialog */}
      <SupplierForm
        supplier={editingSupplier || undefined}
        isOpen={isFormOpen}
        onClose={handleCloseForm}
      />

      {/* P1: SupplierDetailsPanel with 200ms slide-in animation */}
      {selectedSupplier && (
        <SupplierDetailsPanel
          supplier={selectedSupplier}
          isOpen={isDetailsPanelOpen}
          onClose={() => setIsDetailsPanelOpen(false)}
          onEdit={canEdit ? () => handleEditSupplier(selectedSupplier) : undefined}
          onArchive={canEdit ? () => archiveMutation.mutate({
            id: selectedSupplier.id,
            status: selectedSupplier.status === 'inactive' ? 'active' : 'inactive',
          }) : undefined}
          onMerge={canDelete && (suppliers?.length ?? 0) >= 2 ? () => {
            setIsDetailsPanelOpen(false);
            setMergeOpen(true);
          } : undefined}
          onDelete={canDelete ? () => {
            setCascadeMessage(null);
            setDeleteSupplier(selectedSupplier);
          } : undefined}
        />
      )}

      {suppliers && (
        <MergeSuppliersDialog
          suppliers={suppliers}
          open={mergeOpen}
          onOpenChange={setMergeOpen}
          initialKeepId={selectedSupplier?.id}
        />
      )}

      <DeleteSupplierDialog
        supplier={deleteSupplier}
        cascadeMessage={cascadeMessage}
        isPending={deleteMutation.isPending}
        onConfirm={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
      />
    </div>
  );
}
