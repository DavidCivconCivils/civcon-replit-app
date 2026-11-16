import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/useDebounce";
import { useSearch } from "wouter";
import { Project, Supplier } from "@shared/schema";
import PurchaseOrderPreview from "@/components/orders/PurchaseOrderPreview";
import PurchaseOrderEdit from "@/components/orders/PurchaseOrderEdit";
import PurchaseOrderDeleteConfirmation from "@/components/orders/PurchaseOrderDeleteConfirmation";
import PendingPurchaseOrders from "@/components/orders/PendingPurchaseOrders";
import ReadyForPoRequisitions from "@/components/orders/ReadyForPoRequisitions";
import PurchaseOrderFilters, { EMPTY_PO_FILTERS, PurchaseOrderFilterValues } from "@/components/orders/PurchaseOrderFilters";
import { exportPurchaseOrderItems } from "@/components/orders/purchaseOrderExport";
import { PurchaseOrderTable } from "@/components/orders/PurchaseOrderTable";
import { PurchaseOrderMobileCards } from "@/components/orders/PurchaseOrderMobileCards";
import { PurchaseOrderToolbar } from "@/components/orders/PurchaseOrderToolbar";
import { usePurchaseOrderMutations } from "@/components/orders/usePurchaseOrderMutations";
import { byName, type PurchaseOrderWithRelations as PurchaseOrder, type PurchaseOrderEmailStatusMap } from "@/components/orders/purchaseOrderListTypes";
import { WorksTypeTag } from "@/components/requisitions/RequisitionRowActions";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Plus } from "lucide-react";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { usePermissions } from "@/hooks/usePermissions";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";

export default function Orders() {
  const { toast } = useToast();
  const search = useSearch();
  const { can } = usePermissions();
  const canCreatePurchaseOrders = can('purchase_orders.create');
  const canIssuePurchaseOrders = can('purchase_orders.issue');
  const canEditPurchaseOrders = can('purchase_orders.edit');
  const canSendEmails = can('purchase_orders.email');
  const canDeletePurchaseOrders = can('purchase_orders.delete');
  const canTagWorksType = can('requisitions.tag_works_type');
  // ?tab= picks the tab (links from "Waiting for you" and My work); otherwise the usual default.
  const [activeTab, setActiveTab] = useState(() => {
    const tab = new URLSearchParams(search).get("tab");
    if (tab === "orders" || tab === "ready-for-po" || tab === "pending-po") return tab;
    return canCreatePurchaseOrders ? "ready-for-po" : "orders";
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState<PurchaseOrderFilterValues>(EMPTY_PO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<number | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [editPurchaseOrderId, setEditPurchaseOrderId] = useState<number | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<PurchaseOrder | null>(null);
  const [selectedOrders, setSelectedOrders] = useState<number[]>([]);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [displayedCount, setDisplayedCount] = useState(100);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const tableContainerRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    const projectId = new URLSearchParams(search).get('projectId');
    if (projectId) {
      setFilters((f) => ({ ...f, project: projectId }));
      setActiveTab("orders");
      setShowFilters(true);
    }
  }, [search]);

  const { data: purchaseOrders = [], isLoading } = useQuery<PurchaseOrder[]>({
    queryKey: ['/api/purchase-orders'],
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnMount: true,
    refetchOnReconnect: true,
  });

  const { data: orderDetails, isLoading: isLoadingDetails } = useQuery<any>({
    queryKey: ['/api/purchase-orders', selectedOrder],
    queryFn: async () => {
      const response = await apiRequest('GET', `/api/purchase-orders/${selectedOrder}`);
      return response.json();
    },
    enabled: selectedOrder !== null,
  });

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
    staleTime: 15 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    staleTime: 15 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const { data: emailStatus = {} } = useQuery<PurchaseOrderEmailStatusMap>({
    queryKey: ['/api/purchase-orders/email-status'],
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval: 2 * 60 * 1000,
    refetchIntervalInBackground: false,
  });

  const hasActiveFilters = Boolean(debouncedSearchTerm) || Object.values(filters).some((v) => v !== "all");

  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter(order => {
      if (debouncedSearchTerm) {
        const searchLower = debouncedSearchTerm.toLowerCase();
        const matchesSearch = (
          order.poNumber.toLowerCase().includes(searchLower) ||
          (order.requisition?.requisitionNumber || '').toLowerCase().includes(searchLower) ||
          (order.supplier?.name || '').toLowerCase().includes(searchLower) ||
          (order.project?.contractNumber || '').toLowerCase().includes(searchLower) ||
          (order.project?.name || '').toLowerCase().includes(searchLower)
        );
        if (!matchesSearch) return false;
      }
      if (filters.status !== "all" && order.status !== filters.status) return false;
      if (filters.supplier !== "all" && order.supplier?.id?.toString() !== filters.supplier) return false;
      if (filters.project !== "all" && order.project?.id?.toString() !== filters.project) return false;
      if (filters.approvedBy !== "all" && order.approvedById !== filters.approvedBy) return false;
      if (filters.worksType !== "all" && order.requisition?.worksType !== filters.worksType) return false;
      return true;
    }).sort((a, b) => {
      // Newest first. Pending POs have no issueDate yet — fall back to createdAt.
      return new Date(b.issueDate ?? b.createdAt ?? 0).getTime() - new Date(a.issueDate ?? a.createdAt ?? 0).getTime();
    });
  }, [purchaseOrders, debouncedSearchTerm, filters]);

  useEffect(() => {
    setDisplayedCount(100);
  }, [debouncedSearchTerm, filters]);

  const {
    tagWorksTypeMutation,
    generatePdfMutation,
    generateWCSMutation,
    emailPurchaseOrderMutation,
    deletePurchaseOrderMutation,
    bulkEmailMutation,
  } = usePurchaseOrderMutations({
    onDeleted: () => setOrderToDelete(null),
    onBulkEmailed: () => {
      setSelectedOrders([]);
      setIsMultiSelectMode(false);
    },
  });

  const handleTagWorksType = (requisitionId: number, worksType: string | null) =>
    tagWorksTypeMutation.mutate({ requisitionId, worksType });

  const displayedOrders = useMemo(() => filteredOrders.slice(0, displayedCount), [filteredOrders, displayedCount]);

  // Legacy Pending POs (auto-created before Finance raised POs manually), awaiting issue
  const pendingPurchaseOrders = useMemo(() => {
    return purchaseOrders
      .filter((order) => order.status === 'pending')
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
  }, [purchaseOrders]);
  const showPendingTab = canIssuePurchaseOrders && pendingPurchaseOrders.length > 0;
  // Tabs this user can't see fall back to the orders list.
  const currentTab =
    (activeTab === "ready-for-po" && canCreatePurchaseOrders) || (activeTab === "pending-po" && showPendingTab)
      ? activeTab
      : "orders";

  const loadMore = useCallback(() => {
    if (isLoadingMore || displayedCount >= filteredOrders.length) return;
    setIsLoadingMore(true);
    setTimeout(() => {
      setDisplayedCount(prev => prev + Math.min(100, filteredOrders.length - prev));
      setIsLoadingMore(false);
    }, 300);
  }, [isLoadingMore, displayedCount, filteredOrders.length]);

  // Scroll detection for infinite loading
  useEffect(() => {
    const container = tableContainerRef.current;
    if (!container) return;
    const handleScroll = () => {
      if (isLoadingMore || displayedCount >= filteredOrders.length) return;
      if (container.scrollTop + container.clientHeight >= container.scrollHeight - 200) loadMore();
    };
    container.addEventListener('scroll', handleScroll);
    return () => container.removeEventListener('scroll', handleScroll);
  }, [loadMore, isLoadingMore, displayedCount, filteredOrders.length]);

  const sortedSuppliers = useMemo(() => [...suppliers].sort(byName), [suppliers]);
  const sortedProjects = useMemo(() => [...projects].sort(byName), [projects]);
  const sortedApprovers = useMemo(() => {
    const approverMap = new Map<string, string>();
    purchaseOrders.forEach(order => {
      if (order.approvedById && order.approvedByName && order.approvedByName.trim() !== '') {
        approverMap.set(order.approvedById, order.approvedByName);
      }
    });
    return Array.from(approverMap.entries()).map(([id, name]) => ({ id, name })).sort(byName);
  }, [purchaseOrders]);

  const emailingId = emailPurchaseOrderMutation.isPending ? emailPurchaseOrderMutation.variables : null;
  const emailOrder = (id: number) => {
    if (!emailPurchaseOrderMutation.isPending) emailPurchaseOrderMutation.mutate(id);
  };

  const handlePreview = (orderId: number) => {
    setSelectedOrder(orderId);
    setIsPreviewOpen(true);
  };

  const handleClosePreview = () => {
    setIsPreviewOpen(false);
    setSelectedOrder(null);
  };

  const handleSelectOrder = (orderId: number) => {
    setSelectedOrders(prev => prev.includes(orderId) ? prev.filter(id => id !== orderId) : [...prev, orderId]);
  };
  const allDisplayedSelected = displayedOrders.length > 0 && selectedOrders.length === displayedOrders.length;
  const toggleSelectAll = () => setSelectedOrders(allDisplayedSelected ? [] : displayedOrders.map(order => order.id));

  const handleExcelExport = async () => {
    const useSelection = isMultiSelectMode && selectedOrders.length > 0;
    if (!useSelection && filteredOrders.length === 0) {
      toast({ title: "No orders to export", description: "Please select orders or adjust your filters.", variant: "destructive" });
      return;
    }
    // Only send ids for a subset; the unfiltered list is the server's default.
    const ids = useSelection ? selectedOrders : hasActiveFilters ? filteredOrders.map(o => o.id) : null;
    setIsExporting(true);
    try {
      const rowCount = await exportPurchaseOrderItems(ids, useSelection);
      if (rowCount === 0) {
        toast({ title: "No items to export", description: "The selected orders have no items.", variant: "destructive" });
      } else {
        toast({
          title: "Export successful",
          description: `${rowCount} item rows from ${ids ? ids.length : filteredOrders.length} purchase orders exported to Excel.`,
        });
      }
    } catch (error) {
      toast({ title: "Export failed", description: getApiErrorMessage(error, "Failed to export purchase orders. Please try again."), variant: "destructive" });
    } finally {
      setIsExporting(false);
    }
  };

  const worksTypeTag = (order: PurchaseOrder, align: "start" | "end" = "start") => (
    <WorksTypeTag
      requisitionId={order.requisitionId}
      worksType={order.requisition?.worksType}
      label={order.poNumber}
      canTag={canTagWorksType}
      onTag={handleTagWorksType}
      align={align}
    />
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-3">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Purchase Orders</h1>
          <span className="inline-flex items-center gap-1.5 text-xs text-green-600 font-normal">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
            </span>
            Live
          </span>
          <HelpTooltip content={HELP_CONTENT.processes.purchaseOrderFlow} side="right" />
        </div>
        {canCreatePurchaseOrders && (
          <Button onClick={() => setActiveTab("ready-for-po")} className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            Raise PO
          </Button>
        )}
      </div>

      <div className="surface-soft-info border border-primary/25 rounded-lg p-3 sm:p-4">
        <div className="flex items-start gap-2">
          <div className="flex-shrink-0">
            <HelpTooltip content={HELP_CONTENT.processes.approvalWorkflow} side="right" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-medium text-primary mb-1">Procurement Process Overview</h3>
            <p className="text-xs sm:text-sm text-foreground/80">{HELP_CONTENT.processes.requisitionFlow}</p>
          </div>
        </div>
      </div>

      <Tabs value={currentTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="mb-4 w-full sm:w-auto grid grid-cols-1 sm:grid-cols-auto sm:flex h-auto sm:h-10 gap-1 sm:gap-0">
          <TabsTrigger value="orders" className="text-xs sm:text-sm py-2 sm:py-1.5">Purchase Orders</TabsTrigger>
          {canCreatePurchaseOrders && (
            <TabsTrigger value="ready-for-po" className="text-xs sm:text-sm py-2 sm:py-1.5">Ready for PO</TabsTrigger>
          )}
          {showPendingTab && (
            <TabsTrigger value="pending-po" className="text-xs sm:text-sm py-2 sm:py-1.5">
              <span>Pending PO</span>
              <span className="ml-1 sm:ml-2 inline-flex h-4 min-w-4 sm:h-5 sm:min-w-5 px-1 items-center justify-center rounded-full bg-primary text-xs text-white">
                {pendingPurchaseOrders.length}
              </span>
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="orders" className="space-y-3 sm:space-y-4">
          <PurchaseOrderToolbar
            showFilters={showFilters}
            onToggleFilters={() => setShowFilters(!showFilters)}
            isMultiSelectMode={isMultiSelectMode}
            onToggleMultiSelect={() => {
              setIsMultiSelectMode(!isMultiSelectMode);
              setSelectedOrders([]);
            }}
            selectedCount={selectedOrders.length}
            canEmail={canSendEmails}
            onBulkEmail={() => bulkEmailMutation.mutate(selectedOrders)}
            isBulkEmailing={bulkEmailMutation.isPending}
            onExport={handleExcelExport}
            isExporting={isExporting}
            onClearSelection={() => setSelectedOrders([])}
            hasOrders={filteredOrders.length > 0}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            filtersPanel={
              <PurchaseOrderFilters
                values={filters}
                onChange={setFilters}
                onClear={() => {
                  setFilters(EMPTY_PO_FILTERS);
                  setSearchTerm("");
                }}
                suppliers={sortedSuppliers}
                projects={sortedProjects}
                approvers={sortedApprovers}
              />
            }
          />

          <div className="bg-card rounded-lg shadow overflow-hidden">
            <div ref={tableContainerRef} className="max-h-[70vh] overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
              <div className="px-4 py-5 sm:px-6 border-b border-border">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-medium text-foreground">All Purchase Orders</h3>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Showing {displayedOrders.length} of {filteredOrders.length} orders</span>
                    {hasActiveFilters && (
                      <span className="badge-soft-info px-2 py-1 rounded-full text-xs">Filtered</span>
                    )}
                  </div>
                </div>
              </div>
              {isLoading ? (
                <>
                  <div className="hidden sm:block p-4">
                    <LoadingTableRows rowCount={8} columnCount={7} />
                  </div>
                  <div className="block sm:hidden p-4">
                    <LoadingCardGrid cardCount={4} />
                  </div>
                </>
              ) : filteredOrders.length > 0 ? (
                <>
                  <PurchaseOrderTable
                    orders={displayedOrders}
                    isMultiSelectMode={isMultiSelectMode}
                    selectedOrders={selectedOrders}
                    onSelectOrder={handleSelectOrder}
                    onPreview={handlePreview}
                    onEdit={setEditPurchaseOrderId}
                    onEmail={emailOrder}
                    onDelete={setOrderToDelete}
                    emailingId={emailingId}
                    isDeleting={deletePurchaseOrderMutation.isPending}
                    canEdit={canEditPurchaseOrders}
                    canEmail={canSendEmails}
                    canDelete={canDeletePurchaseOrders}
                    emailStatus={emailStatus}
                    renderWorksTypeTag={worksTypeTag}
                    allSelected={allDisplayedSelected}
                    onToggleSelectAll={toggleSelectAll}
                  />

                  <PurchaseOrderMobileCards
                    orders={displayedOrders}
                    isMultiSelectMode={isMultiSelectMode}
                    selectedOrders={selectedOrders}
                    onSelectOrder={handleSelectOrder}
                    onPreview={handlePreview}
                    onEdit={setEditPurchaseOrderId}
                    onEmail={emailOrder}
                    onDelete={setOrderToDelete}
                    emailingId={emailingId}
                    isDeleting={deletePurchaseOrderMutation.isPending}
                    canEdit={canEditPurchaseOrders}
                    canEmail={canSendEmails}
                    canDelete={canDeletePurchaseOrders}
                    emailStatus={emailStatus}
                    renderWorksTypeTag={worksTypeTag}
                  />

                  {isLoadingMore && (
                    <div className="p-4 text-center border-t">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-sm text-muted-foreground">Loading more orders...</span>
                      </div>
                    </div>
                  )}

                  {!isLoadingMore && displayedCount < filteredOrders.length && (
                    <div className="p-4 text-center border-t">
                      <Button variant="outline" onClick={loadMore} className="w-full sm:w-auto">
                        Load More Orders ({filteredOrders.length - displayedCount} remaining)
                      </Button>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-8 text-center">
                  <h3 className="text-lg font-medium mb-2">No Purchase Orders Found</h3>
                  <p className="text-muted-foreground mb-4">
                    {hasActiveFilters ? "Try adjusting your search or filters." : "No purchase orders have been created yet."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {canCreatePurchaseOrders && (
          <TabsContent value="ready-for-po">
            <ReadyForPoRequisitions projects={projects} suppliers={suppliers} />
          </TabsContent>
        )}

        {showPendingTab && (
          <TabsContent value="pending-po" className="space-y-4">
            <PendingPurchaseOrders orders={pendingPurchaseOrders} isLoading={isLoading} onView={handlePreview} />
          </TabsContent>
        )}
      </Tabs>

      <Dialog open={isPreviewOpen} onOpenChange={handleClosePreview}>
        <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Purchase Order Preview</DialogTitle>
          </DialogHeader>
          {isLoadingDetails ? (
            <div className="p-8 text-center">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
              <p className="mt-2 text-muted-foreground">Loading details...</p>
            </div>
          ) : orderDetails ? (
            <PurchaseOrderPreview
              data={orderDetails}
              onExportPdf={() => generatePdfMutation.mutate(orderDetails.id)}
              onExportWCS={() => generateWCSMutation.mutate(orderDetails.id)}
              onEmail={canSendEmails ? () => emailOrder(orderDetails.id) : undefined}
              isEmailing={emailingId === orderDetails.id}
            />
          ) : (
            <p className="text-muted-foreground">Could not load purchase order details.</p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={editPurchaseOrderId !== null} onOpenChange={(open) => !open && setEditPurchaseOrderId(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Purchase Order</DialogTitle>
          </DialogHeader>
          {editPurchaseOrderId && (
            <PurchaseOrderEdit purchaseOrderId={editPurchaseOrderId} onClose={() => setEditPurchaseOrderId(null)} />
          )}
        </DialogContent>
      </Dialog>

      {orderToDelete && (
        <PurchaseOrderDeleteConfirmation
          isOpen={orderToDelete !== null}
          onClose={() => setOrderToDelete(null)}
          onConfirm={(reason) => deletePurchaseOrderMutation.mutate({ id: orderToDelete.id, reason })}
          purchaseOrder={orderToDelete}
          isDeleting={deletePurchaseOrderMutation.isPending}
        />
      )}
    </div>
  );
}
