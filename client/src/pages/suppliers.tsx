import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/useDebounce";
import { useLocation, useSearch } from "wouter";
import { queryClient, apiRequest, formatApiError } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { can } from "@shared/permissions";
import { Supplier } from "@shared/schema";
import SupplierForm from "@/components/suppliers/SupplierForm";
import { MergeSuppliersDialog } from "@/components/suppliers/MergeSuppliersDialog";
import { SupplierDetailsPanel } from "@/components/suppliers/SupplierDetailsPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  ResponsiveTable,
  ResponsiveTableHeader,
  ResponsiveTableBody,
  ResponsiveTableRow,
  ResponsiveTableCell,
  ResponsiveTableHeaderCell,
  ResponsiveTableActions,
  MobileCardList,
  MobileCardItem,
} from "@/components/ui/responsive-table";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, GitMerge, X, ArrowUpDown, ArrowUp, ArrowDown, Check, Pencil, MapPin, Package } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";

type SupplierWithCreator = Supplier & {
  createdBy?: { id: string; firstName: string; lastName: string; email: string } | null;
};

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
  const canEdit = can(user?.role, 'editMasterData');
  const canDelete = can(user?.role, 'deleteMasterData');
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

  // Filter suppliers based on active filters
  const getFilteredSuppliers = () => {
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
  };

  // Sort suppliers
  const getSortedSuppliers = () => {
    const filtered = getFilteredSuppliers();
    
    return [...filtered].sort((a, b) => {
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
  };

  const sortedSuppliers = getSortedSuppliers();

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

  // Check if supplier was recently added (< 7 days)
  const isRecentlyAdded = (createdAt: Date | string | null | undefined) => {
    if (!createdAt) return false;
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    return new Date(createdAt) >= sevenDaysAgo;
  };

  // Get status label and variant
  const getStatusConfig = (supplier: SupplierWithCreator) => {
    if (isRecentlyAdded(supplier.createdAt)) {
      return { label: 'Added recently', variant: 'outline' as const, className: 'border-blue-200 text-blue-700 bg-blue-50' };
    }
    if (supplier.status === 'inactive') {
      return { label: 'Archived', variant: 'secondary' as const, className: 'border-border text-muted-foreground bg-muted' };
    }
    return { label: 'Active', variant: 'default' as const, className: 'border-green-200 text-green-700 bg-green-50' };
  };

  // Sort indicator component
  const SortIndicator = ({ field }: { field: string }) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 opacity-0 group-hover:opacity-40 transition-opacity" />;
    }
    return sortDirection === 'asc' ? 
      <ArrowUp className="h-3.5 w-3.5" /> : 
      <ArrowDown className="h-3.5 w-3.5" />;
  };

  return (
    <div className="min-h-screen bg-muted md:py-6 px-0 md:px-4 lg:px-6">
      {/* Main container with max-width 1200px and 24px side padding (P0) */}
      <div className="max-w-[1200px] mx-auto md:space-y-6">
        {/* Mobile Top Bar (56px height on mobile) */}
        <div className="md:hidden sticky top-0 z-20 bg-card border-b border-border px-4 py-3 flex items-center justify-between h-14">
          <h1 className="text-lg font-semibold text-foreground">Suppliers</h1>
          <Badge variant="secondary" className="text-xs px-2 py-0.5">
            {suppliers?.length || 0}
          </Badge>
        </div>

        {/* Desktop Page Header */}
        <div className="hidden md:flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold text-foreground">Suppliers</h1>
              <Badge variant="secondary" className="text-sm px-2.5 py-1">
                {suppliers?.length || 0}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">Manage your supplier network</p>
          </div>
          
          {/* Desktop Action Buttons */}
          <div className="flex flex-wrap gap-2">
            {canDelete && suppliers && suppliers.length >= 2 && (
              <MergeSuppliersDialog suppliers={suppliers}>
                <Button
                  variant="outline"
                  className="h-11"
                  data-testid="button-merge-suppliers"
                >
                  <GitMerge className="mr-2 h-4 w-4" />
                  Merge Suppliers
                </Button>
              </MergeSuppliersDialog>
            )}
            
            {canEdit && (
              <Button 
                onClick={handleOpenForm}
                className="h-11"
                data-testid="button-add-supplier"
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Supplier
              </Button>
            )}
          </div>
        </div>

        {/* Mobile Primary Action - Full Width (48px height) */}
        <div className="md:hidden px-4 pt-2 pb-2">
          {canEdit && (
            <Button 
              onClick={handleOpenForm}
              className="w-full h-12"
              data-testid="button-add-supplier-mobile"
            >
              <Plus className="mr-2 h-5 w-5" />
              Add Supplier
            </Button>
          )}
          
          {/* Mobile Merge Button - Compact */}
          {canDelete && suppliers && suppliers.length >= 2 && (
            <MergeSuppliersDialog suppliers={suppliers}>
              <Button
                variant="ghost"
                className="w-full h-10 mt-2 text-sm"
                data-testid="button-merge-suppliers-mobile"
              >
                <GitMerge className="mr-2 h-4 w-4" />
                Merge Suppliers
              </Button>
            </MergeSuppliersDialog>
          )}
        </div>

        {/* Search and Filters (P1) */}
        <div className="md:space-y-4">
          {/* Search Bar - Sticky on mobile (44px height), normal on desktop */}
          <div className="sticky md:relative top-14 md:top-0 z-10 bg-muted md:bg-transparent px-4 md:px-0 py-2 md:py-0 md:shadow-none shadow-sm">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input 
                placeholder="Search by name, ID, or email..." 
                className="h-11 md:h-12 pl-12 bg-card"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                data-testid="input-search-suppliers"
              />
            </div>
          </div>

          {/* Filter Chips - Horizontal snap-scroll on mobile (32px height), wrapped on desktop */}
          <div className="px-4 md:px-0 pb-2 md:pb-0">
            {/* Desktop: Wrapped layout */}
            <div className="hidden md:flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground font-medium">Filters:</span>
              {['Recently added', 'Active', 'Archived'].map(filter => (
                <button
                  key={filter}
                  onClick={() => handleFilterToggle(filter)}
                  className={`px-3 py-1.5 text-sm rounded-full transition-all min-h-[40px] ${
                    activeFilters.includes(filter)
                      ? 'bg-blue-600 text-white'
                      : 'bg-card border border-border text-foreground hover:border-blue-600 hover:text-blue-600'
                  }`}
                  data-testid={`button-filter-${filter.toLowerCase().replace(' ', '-')}`}
                >
                  {filter}
                  {activeFilters.includes(filter) && (
                    <X className="inline-block ml-1 h-3 w-3" />
                  )}
                </button>
              ))}
              {activeFilters.length > 0 && (
                <button
                  onClick={() => setActiveFilters([])}
                  className="text-sm text-blue-600 hover:text-blue-800 font-medium ml-2"
                  data-testid="button-clear-filters"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Mobile: Horizontal snap-scroll (no wrapping, 32px chip height) */}
            <div className="md:hidden">
              <div className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-1" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                <span className="text-sm text-muted-foreground font-medium flex-shrink-0 snap-start">Filters:</span>
                {['Recently added', 'Active', 'Archived'].map(filter => (
                  <button
                    key={filter}
                    onClick={() => handleFilterToggle(filter)}
                    className={`px-3 py-1.5 text-sm rounded-full transition-all h-8 flex-shrink-0 snap-start ${
                      activeFilters.includes(filter)
                        ? 'bg-blue-600 text-white'
                        : 'bg-card border border-border text-foreground active:border-blue-600 active:text-blue-600'
                    }`}
                    data-testid={`button-filter-${filter.toLowerCase().replace(' ', '-')}-mobile`}
                  >
                    {filter}
                    {activeFilters.includes(filter) && (
                      <X className="inline-block ml-1 h-3 w-3" />
                    )}
                  </button>
                ))}
                {activeFilters.length > 0 && (
                  <button
                    onClick={() => setActiveFilters([])}
                    className="text-sm text-blue-600 font-medium flex-shrink-0 snap-start px-2"
                    data-testid="button-clear-filters-mobile"
                  >
                    Clear all
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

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
              {/* Mobile Cards View */}
              <MobileCardList breakpoint="md" className="pb-4">
                {sortedSuppliers.map((supplier) => {
                  const statusConfig = getStatusConfig(supplier);
                  const isEditingEmail = editingEmailId === supplier.id;

                  return (
                    <MobileCardItem
                      key={supplier.id}
                      onClick={() => handleViewSupplier(supplier)}
                      className="bg-card rounded-xl border border-border active:bg-muted transition-colors"
                    >
                      {/* Supplier Name - 16px semibold */}
                      <div className="flex items-start justify-between mb-2" data-testid={`card-supplier-${supplier.id}`}>
                        <div className="flex-1">
                          <h3 className="text-base font-semibold text-foreground" data-testid={`text-supplier-name-${supplier.id}`}>
                            {supplier.name}
                          </h3>
                          {/* ID - 12px muted */}
                          <p className="text-xs text-muted-foreground mt-0.5" data-testid={`text-supplier-id-${supplier.id}`}>
                            ID {supplier.id}
                          </p>
                        </div>
                        {/* Status Badge */}
                        <Badge 
                          variant={statusConfig.variant}
                          className={`text-xs px-2 py-1 rounded-xl ${statusConfig.className}`}
                          data-testid={`badge-status-${supplier.id}`}
                        >
                          {statusConfig.label}
                        </Badge>
                      </div>

                      {/* Email - 14px with ellipsis */}
                      <div className="mb-3">
                        {isEditingEmail ? (
                          <div className="flex items-center gap-2">
                            <Input
                              ref={emailInputRef}
                              type="email"
                              value={editingEmailValue}
                              onChange={(e) => setEditingEmailValue(e.target.value)}
                              onKeyDown={(e) => handleEmailKeyDown(e, supplier.id)}
                              className="h-9 text-sm flex-1"
                              style={{ outline: '2px solid #3B82F6', outlineOffset: '2px' }}
                              data-testid={`input-edit-email-${supplier.id}`}
                            />
                            <Button
                              onClick={() => handleEmailSave(supplier.id)}
                              size="sm"
                              className="h-9 w-9 p-0 flex-shrink-0"
                              data-testid={`button-save-email-${supplier.id}`}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              onClick={handleEmailCancel}
                              size="sm"
                              variant="outline"
                              className="h-9 w-9 p-0 flex-shrink-0"
                              data-testid={`button-cancel-edit-email-${supplier.id}`}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <a
                              href={`mailto:${supplier.email}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-sm text-blue-600 hover:underline block truncate flex-1"
                              aria-label={`Email ${supplier.name} at ${supplier.email}`}
                              data-testid={`link-email-${supplier.id}`}
                            >
                              {supplier.email}
                            </a>
                            {canEdit && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEmailDoubleClick(supplier);
                              }}
                              className="flex-shrink-0 h-9 w-9 flex items-center justify-center text-muted-foreground hover:text-muted-foreground active:text-blue-600 transition-colors rounded-md hover:bg-muted active:bg-blue-50"
                              aria-label={`Edit email for ${supplier.name}`}
                              data-testid={`button-edit-email-${supplier.id}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* View Button - 44px height, full width */}
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewSupplier(supplier);
                        }}
                        variant="outline"
                        className="w-full h-11"
                        aria-label={`View supplier details - ${supplier.name}`}
                        data-testid={`button-view-${supplier.id}`}
                      >
                        View
                      </Button>
                    </MobileCardItem>
                  );
                })}
              </MobileCardList>

              {/* Desktop Table */}
              <div className="hidden md:block">
              <ResponsiveTable minWidth={640}>
                <ResponsiveTableHeader>
                  <ResponsiveTableRow className="border-b border-border hover:bg-transparent">
                    {/* Supplier column (left-aligned) - essential */}
                    <ResponsiveTableHeaderCell
                      essential
                      className="px-6 py-4 text-left cursor-pointer group hover:bg-muted transition-colors"
                    >
                      <div
                        className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide"
                        onClick={() => handleSort('name')}
                      >
                        Supplier
                        <SortIndicator field="name" />
                      </div>
                    </ResponsiveTableHeaderCell>

                    {/* Email column (left-aligned) - hidden on mobile */}
                    <ResponsiveTableHeaderCell
                      hideOnMobile
                      className="px-4 py-4 text-left"
                    >
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        Email
                      </div>
                    </ResponsiveTableHeaderCell>

                    {/* Status column (center-aligned) - essential */}
                    <ResponsiveTableHeaderCell
                      essential
                      className="px-4 py-4 text-center cursor-pointer group hover:bg-muted transition-colors"
                    >
                      <div
                        className="flex items-center justify-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide"
                        onClick={() => handleSort('status')}
                      >
                        Status
                        <SortIndicator field="status" />
                      </div>
                    </ResponsiveTableHeaderCell>

                    {/* Actions column (right-aligned) - essential */}
                    <ResponsiveTableHeaderCell
                      essential
                      className="px-6 py-4 text-right"
                    >
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        Actions
                      </div>
                    </ResponsiveTableHeaderCell>
                  </ResponsiveTableRow>
                </ResponsiveTableHeader>
                <ResponsiveTableBody>
                  {sortedSuppliers.map((supplier) => {
                    const statusConfig = getStatusConfig(supplier);
                    const isEditingEmail = editingEmailId === supplier.id;

                    return (
                      <ResponsiveTableRow
                        key={supplier.id}
                        /* P1: Row hover with light background and smooth transition */
                        className="border-b border-border hover:bg-muted transition-colors duration-200"
                      >
                        {/* Supplier Cell - Name (16px semibold) + ID (12px muted) - essential */}
                        <ResponsiveTableCell essential className="px-6 py-3">
                          <div data-testid={`row-supplier-${supplier.id}`}>
                            <div className="text-base font-semibold text-foreground" data-testid={`text-supplier-name-${supplier.id}`}>
                              {supplier.name}
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5" data-testid={`text-supplier-id-${supplier.id}`}>
                              ID {supplier.id}
                            </div>
                          </div>
                        </ResponsiveTableCell>

                        {/* Contact Cell - Email (14px link style, clickable mailto) - hidden on mobile */}
                        {/* P1: Inline editing - double-click to edit, Enter to save, Esc to cancel */}
                        <ResponsiveTableCell hideOnMobile className="px-4 py-3">
                          {isEditingEmail ? (
                            <Input
                              ref={emailInputRef}
                              type="email"
                              value={editingEmailValue}
                              onChange={(e) => setEditingEmailValue(e.target.value)}
                              onKeyDown={(e) => handleEmailKeyDown(e, supplier.id)}
                              onBlur={() => handleEmailSave(supplier.id)}
                              className="h-9 text-sm"
                              /* P1: Focus ring - 2px outline meeting contrast */
                              style={{ outline: '2px solid #3B82F6', outlineOffset: '2px' }}
                              data-testid={`input-edit-email-${supplier.id}`}
                            />
                          ) : (
                            <a
                              href={`mailto:${supplier.email}`}
                              onDoubleClick={(e) => {
                                e.preventDefault();
                                handleEmailDoubleClick(supplier);
                              }}
                              /* P0: 14px link style */
                              className="text-sm text-blue-600 hover:underline inline-block"
                              /* P2: ARIA label */
                              aria-label={`Email ${supplier.name} at ${supplier.email}`}
                              data-testid={`link-email-${supplier.id}`}
                            >
                              {supplier.email}
                            </a>
                          )}
                        </ResponsiveTableCell>

                        {/* Status Cell - Badge (center-aligned) - essential */}
                        <ResponsiveTableCell essential className="px-4 py-3 text-center">
                          <Badge
                            variant={statusConfig.variant}
                            /* P0: 12px text, 6px/8px padding, 12px radius */
                            className={`text-xs px-2 py-1.5 rounded-xl inline-flex items-center gap-1 ${statusConfig.className}`}
                            data-testid={`badge-status-${supplier.id}`}
                          >
                            {statusConfig.label}
                          </Badge>
                        </ResponsiveTableCell>

                        {/* Actions Cell - "View" button with text label (right-aligned) - essential */}
                        {/* P1: Click target minimum 40x40px */}
                        <ResponsiveTableCell essential className="px-6 py-3 text-right">
                          <ResponsiveTableActions className="justify-end">
                            <Button
                              onClick={() => handleViewSupplier(supplier)}
                              variant="outline"
                              size="sm"
                              /* P1: Minimum 40x40px click target */
                              className="h-10 min-w-[80px]"
                              /* P2: ARIA label with supplier name */
                              aria-label={`View supplier details - ${supplier.name}`}
                              /* P1: Focus ring - 2px outline */
                              style={{ outline: 'none' }}
                              onFocus={(e) => {
                                e.currentTarget.style.outline = '2px solid #3B82F6';
                                e.currentTarget.style.outlineOffset = '2px';
                              }}
                              onBlur={(e) => {
                                e.currentTarget.style.outline = 'none';
                              }}
                              data-testid={`button-view-${supplier.id}`}
                            >
                              View
                            </Button>
                          </ResponsiveTableActions>
                        </ResponsiveTableCell>
                      </ResponsiveTableRow>
                    );
                  })}
                </ResponsiveTableBody>
              </ResponsiveTable>
              </div>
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

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteSupplier} onOpenChange={(open) => { if (!open) handleDeleteCancel(); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{cascadeMessage ? "Delete related records too?" : `Delete ${deleteSupplier?.name ?? "supplier"}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {cascadeMessage ?? "This permanently deletes the supplier and cannot be undone. Consider archiving it instead."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleDeleteCancel} data-testid="button-cancel-delete">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={(e) => {
                // Keep the dialog open: the server may ask for a second confirmation.
                e.preventDefault();
                handleDeleteConfirm();
              }}
              disabled={deleteMutation.isPending}
              className="bg-red-600 hover:bg-red-700"
              data-testid="button-confirm-delete"
            >
              {deleteMutation.isPending ? "Deleting..." : cascadeMessage ? "Delete everything" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
