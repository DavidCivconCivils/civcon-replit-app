import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/useDebounce";
import { useSearch } from "wouter";
import { PurchaseOrder as BasePurchaseOrder, Requisition, Project, Supplier } from "@shared/schema";
import { can } from "@shared/permissions";
import PurchaseOrderPreview from "@/components/orders/PurchaseOrderPreview";
import PurchaseOrderEdit from "@/components/orders/PurchaseOrderEdit";
import PurchaseOrderDeleteConfirmation from "@/components/orders/PurchaseOrderDeleteConfirmation";
import PendingPurchaseOrders from "@/components/orders/PendingPurchaseOrders";
import PurchaseOrderFilters, { EMPTY_PO_FILTERS, PurchaseOrderFilterValues } from "@/components/orders/PurchaseOrderFilters";
import { exportPurchaseOrderItems } from "@/components/orders/purchaseOrderExport";
import { EmailDeliveryIndicator } from "@/components/orders/EmailDeliveryIndicator";
import { WorksTypeTag } from "@/components/requisitions/RequisitionRowActions";
import { getApiErrorMessage, triggerBlobDownload } from "@/components/requisitions/requisitionHelpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, ResponsiveTableActions, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PerformanceBadge } from "@/components/ui/performance-badge";
import { calculateOrderPerformance } from "@/lib/orderPerformance";
import { Filter, Search, Eye, Edit, Mail, Square, CheckSquare, Send, Trash2, Loader2, Download, MoreVertical } from "lucide-react";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";

// Extended type to include server-added fields
type PurchaseOrder = BasePurchaseOrder & {
  approvedByName?: string | null;
  supplier?: Supplier | null;
  project?: Project | null;
  requisition?: Requisition | null;
};

const byName = <T extends { name?: string | null }>(a: T, b: T) =>
  (a.name || '').toLowerCase().localeCompare((b.name || '').toLowerCase());

export default function Orders() {
  const { user } = useAuth();
  const { toast } = useToast();
  const search = useSearch();
  const canManagePurchaseOrders = can(user?.role, 'managePurchaseOrders');
  const canTagWorksType = can(user?.role, 'tagWorksType');
  const [activeTab, setActiveTab] = useState(() => (canManagePurchaseOrders ? "pending-po" : "orders"));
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

  // Users without PO management only have the orders tab.
  const currentTab = canManagePurchaseOrders ? activeTab : "orders";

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

  const { data: emailStatus = {} } = useQuery<Record<number, {
    status: 'sent' | 'failed' | 'pending';
    lastSentAt?: Date;
    recipient?: string;
    messageId?: string;
    errorMessage?: string;
  }>>({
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

  const tagWorksTypeMutation = useMutation({
    mutationFn: ({ requisitionId, worksType }: { requisitionId: number; worksType: string | null }) =>
      apiRequest('PATCH', `/api/requisitions/${requisitionId}/works-type`, { worksType }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      toast({ title: "Works type updated" });
    },
    onError: (error: Error) =>
      toast({ title: "Failed to update works type", description: getApiErrorMessage(error, ""), variant: "destructive" }),
  });
  const handleTagWorksType = (requisitionId: number, worksType: string | null) =>
    tagWorksTypeMutation.mutate({ requisitionId, worksType });

  const displayedOrders = useMemo(() => filteredOrders.slice(0, displayedCount), [filteredOrders, displayedCount]);

  // Pending POs awaiting Finance to enter into QuickBooks and issue (newest first)
  const pendingPurchaseOrders = useMemo(() => {
    return purchaseOrders
      .filter((order) => order.status === 'pending')
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
  }, [purchaseOrders]);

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

  const generatePdfMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const response = await apiRequest("GET", `/api/purchase-orders/${orderId}/pdf`);
      triggerBlobDownload(await response.blob(), `PO-${orderId}.pdf`);
    },
    onError: (error: Error) => {
      toast({ title: "Error generating PDF", description: getApiErrorMessage(error, "PDF could not be generated."), variant: "destructive" });
    }
  });

  const generateWCSMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const response = await apiRequest("GET", `/api/purchase-orders/${orderId}/wcs-export`);
      triggerBlobDownload(await response.blob(), `PO-${orderId}_WCS_Export.xlsx`);
    },
    onSuccess: () => {
      toast({ title: "WCS Export Generated", description: "Excel file has been downloaded successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Error generating WCS export", description: getApiErrorMessage(error, "Export failed."), variant: "destructive" });
    }
  });

  const emailPurchaseOrderMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/purchase-orders/${id}/email`);
      const data = await res.json();
      if (data?.success === false) {
        throw new Error(data.message || data.error || "Failed to send email");
      }
      return data;
    },
    onSuccess: (data) => {
      toast({
        title: "Email queued",
        description: `Sending the purchase order to ${data.recipientName || 'supplier'} in the background.`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Email failed",
        description: getApiErrorMessage(error, "Failed to send purchase order email."),
        variant: "destructive",
        duration: 7000,
      });
    },
  });
  const emailingId = emailPurchaseOrderMutation.isPending ? emailPurchaseOrderMutation.variables : null;
  const emailOrder = (id: number) => {
    if (!emailPurchaseOrderMutation.isPending) emailPurchaseOrderMutation.mutate(id);
  };

  const deletePurchaseOrderMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: number; reason: string }) => {
      return apiRequest("DELETE", `/api/purchase-orders/${id}`, { reason });
    },
    onSuccess: () => {
      toast({
        title: "Purchase order deleted",
        description: "Purchase order has been deleted and the requisition has been reverted to pending status. Audit trail recorded.",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      setOrderToDelete(null);
    },
    onError: (error: Error) => {
      toast({ title: "Delete failed", description: getApiErrorMessage(error, "Failed to delete purchase order."), variant: "destructive" });
    },
  });

  const bulkEmailMutation = useMutation({
    mutationFn: async (orderIds: number[]) => {
      const res = await apiRequest("POST", `/api/purchase-orders/bulk-email`, { orderIds });
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Emails queued",
        description: `${data.queued ?? 0} purchase orders have been queued for sending. ${data.failed || 0} failed.`,
        variant: data.failed ? "destructive" : "default",
      });
      setSelectedOrders([]);
      setIsMultiSelectMode(false);
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
    },
    onError: (error: Error) => {
      toast({ title: "Bulk email failed", description: getApiErrorMessage(error, "Failed to queue bulk emails."), variant: "destructive" });
    },
  });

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

  const performanceFor = (order: PurchaseOrder) => {
    const req = order.requisition;
    return req?.createdAt && req?.deliveryDate ? calculateOrderPerformance(req.createdAt, req.deliveryDate) : null;
  };
  const requisitionLabel = (order: PurchaseOrder) => order.requisition?.requisitionNumber || `#${order.requisitionId}`;
  const issueDateLabel = (order: PurchaseOrder) => (order.issueDate ? formatDate(order.issueDate) : "Not issued");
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
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 sm:p-4">
        <div className="flex items-start gap-2">
          <div className="flex-shrink-0">
            <HelpTooltip content={HELP_CONTENT.processes.approvalWorkflow} side="right" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-medium text-blue-900 mb-1">Procurement Process Overview</h3>
            <p className="text-xs sm:text-sm text-blue-800">{HELP_CONTENT.processes.requisitionFlow}</p>
          </div>
        </div>
      </div>

      <Tabs value={currentTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="mb-4 w-full sm:w-auto grid grid-cols-1 sm:grid-cols-auto sm:flex h-auto sm:h-10 gap-1 sm:gap-0">
          <TabsTrigger value="orders" className="text-xs sm:text-sm py-2 sm:py-1.5">Purchase Orders</TabsTrigger>
          {canManagePurchaseOrders && (
            <TabsTrigger value="pending-po" className="text-xs sm:text-sm py-2 sm:py-1.5">
              <span>Pending PO</span>
              <span className="ml-1 sm:ml-2 inline-flex h-4 min-w-4 sm:h-5 sm:min-w-5 px-1 items-center justify-center rounded-full bg-primary text-xs text-white">
                {pendingPurchaseOrders.length}
              </span>
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="orders" className="space-y-3 sm:space-y-4">
          <div className="bg-card rounded-lg shadow p-3 sm:p-4">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={showFilters ? "default" : "outline"}
                  className="flex items-center gap-2 text-xs sm:text-sm"
                  onClick={() => setShowFilters(!showFilters)}
                  aria-expanded={showFilters}
                >
                  <Filter className="h-3 w-3 sm:h-4 sm:w-4" />
                  Filter
                </Button>

                <Button
                  variant={isMultiSelectMode ? "default" : "outline"}
                  className="flex items-center gap-2 text-xs sm:text-sm"
                  onClick={() => {
                    setIsMultiSelectMode(!isMultiSelectMode);
                    setSelectedOrders([]);
                  }}
                >
                  {isMultiSelectMode ? <CheckSquare className="h-3 w-3 sm:h-4 sm:w-4" /> : <Square className="h-3 w-3 sm:h-4 sm:w-4" />}
                  <span className="hidden sm:inline">Multi-Select</span>
                  <span className="sm:hidden">Multi</span>
                </Button>

                {isMultiSelectMode && selectedOrders.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm text-muted-foreground">{selectedOrders.length} selected</span>
                    {canManagePurchaseOrders && (
                      <Button
                        size="sm"
                        className="flex items-center gap-2 text-xs sm:text-sm"
                        onClick={() => bulkEmailMutation.mutate(selectedOrders)}
                        disabled={bulkEmailMutation.isPending}
                      >
                        {bulkEmailMutation.isPending ? <Loader2 className="h-3 w-3 sm:h-4 sm:w-4 animate-spin" /> : <Send className="h-3 w-3 sm:h-4 sm:w-4" />}
                        <span className="hidden sm:inline">Email Selected</span>
                        <span className="sm:hidden">Email</span>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex items-center gap-2 text-xs sm:text-sm"
                      onClick={handleExcelExport}
                      disabled={isExporting}
                      aria-label="Export selected to Excel"
                      data-testid="button-export-selected"
                    >
                      <Download className="h-3 w-3 sm:h-4 sm:w-4" />
                      <span className="hidden sm:inline">Export</span>
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setSelectedOrders([])} className="text-xs sm:text-sm">
                      Clear
                    </Button>
                  </div>
                )}

                {!isMultiSelectMode && filteredOrders.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex items-center gap-2 text-xs sm:text-sm"
                    onClick={handleExcelExport}
                    disabled={isExporting}
                    data-testid="button-export-filtered"
                  >
                    {isExporting ? <Loader2 className="h-3 w-3 sm:h-4 sm:w-4 animate-spin" /> : <Download className="h-3 w-3 sm:h-4 sm:w-4" />}
                    <span className="hidden sm:inline">Export to Excel</span>
                    <span className="sm:hidden">Export</span>
                  </Button>
                )}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search orders..."
                  aria-label="Search purchase orders"
                  className="pl-10"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            {showFilters && (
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
            )}
          </div>

          <div className="bg-card rounded-lg shadow overflow-hidden">
            <div ref={tableContainerRef} className="max-h-[70vh] overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
              <div className="px-4 py-5 sm:px-6 border-b border-border">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-medium text-foreground">All Purchase Orders</h3>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Showing {displayedOrders.length} of {filteredOrders.length} orders</span>
                    {hasActiveFilters && (
                      <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-xs">Filtered</span>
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
                  <div className="hidden sm:block">
                    <ResponsiveTable>
                      <ResponsiveTableHeader>
                        <ResponsiveTableRow>
                          {isMultiSelectMode && (
                            <ResponsiveTableHeaderCell essential className="w-12">
                              <button
                                type="button"
                                onClick={toggleSelectAll}
                                className="p-1 touch-target-44"
                                aria-label={allDisplayedSelected ? "Deselect all orders" : "Select all orders"}
                              >
                                {allDisplayedSelected ? <CheckSquare className="icon-responsive-sm" /> : <Square className="icon-responsive-sm" />}
                              </button>
                            </ResponsiveTableHeaderCell>
                          )}
                          <ResponsiveTableHeaderCell essential>PO #</ResponsiveTableHeaderCell>
                          <ResponsiveTableHeaderCell hideOnMobile>Requisition #</ResponsiveTableHeaderCell>
                          <ResponsiveTableHeaderCell essential>Supplier</ResponsiveTableHeaderCell>
                          <ResponsiveTableHeaderCell hideOnMobile>Works Type</ResponsiveTableHeaderCell>
                          <ResponsiveTableHeaderCell hideOnTablet>Project Contract</ResponsiveTableHeaderCell>
                          <ResponsiveTableHeaderCell hideOnMobile>Issue Date</ResponsiveTableHeaderCell>
                          <ResponsiveTableHeaderCell essential>Total</ResponsiveTableHeaderCell>
                          <ResponsiveTableHeaderCell hideOnMobile>Email Status</ResponsiveTableHeaderCell>
                          <ResponsiveTableHeaderCell hideOnTablet>Performance</ResponsiveTableHeaderCell>
                          <ResponsiveTableHeaderCell essential className="text-right min-w-[140px] action-column-fixed">Actions</ResponsiveTableHeaderCell>
                        </ResponsiveTableRow>
                      </ResponsiveTableHeader>
                      <ResponsiveTableBody>
                        {displayedOrders.map((order) => {
                          const performance = performanceFor(order);
                          const isSelected = selectedOrders.includes(order.id);
                          return (
                            <ResponsiveTableRow key={order.id}>
                              {isMultiSelectMode && (
                                <ResponsiveTableCell essential>
                                  <button
                                    type="button"
                                    onClick={() => handleSelectOrder(order.id)}
                                    className="p-1 touch-target-44"
                                    aria-label={`${isSelected ? 'Deselect' : 'Select'} ${order.poNumber}`}
                                    aria-pressed={isSelected}
                                  >
                                    {isSelected ? <CheckSquare className="icon-responsive-sm text-primary" /> : <Square className="icon-responsive-sm" />}
                                  </button>
                                </ResponsiveTableCell>
                              )}
                              <ResponsiveTableCell essential className="font-medium font-mono text-truncate-responsive">{order.poNumber}</ResponsiveTableCell>
                              <ResponsiveTableCell hideOnMobile className="font-mono">{requisitionLabel(order)}</ResponsiveTableCell>
                              <ResponsiveTableCell essential className="font-medium text-truncate-responsive">{order.supplier?.name || 'Unknown'}</ResponsiveTableCell>
                              <ResponsiveTableCell hideOnMobile>{worksTypeTag(order)}</ResponsiveTableCell>
                              <ResponsiveTableCell hideOnTablet className="font-mono">{order.project?.contractNumber || 'N/A'}</ResponsiveTableCell>
                              <ResponsiveTableCell hideOnMobile>{issueDateLabel(order)}</ResponsiveTableCell>
                              <ResponsiveTableCell essential className="font-medium">{formatCurrency(parseFloat(order.totalAmount.toString()))}</ResponsiveTableCell>
                              <ResponsiveTableCell hideOnMobile className="min-w-[140px]">
                                <EmailDeliveryIndicator purchaseOrderId={order.id} emailStatus={emailStatus[order.id]} />
                              </ResponsiveTableCell>
                              <ResponsiveTableCell hideOnTablet>
                                {performance ? <PerformanceBadge performance={performance} /> : <span className="text-xs text-muted-foreground">N/A</span>}
                              </ResponsiveTableCell>
                              <ResponsiveTableCell essential className="text-right action-column-fixed">
                                <ResponsiveTableActions>
                                  <TooltipProvider>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="btn-action"
                                          onClick={() => handlePreview(order.id)}
                                          aria-label={`View ${order.poNumber}`}
                                          data-testid={`button-preview-order-${order.id}`}
                                        >
                                          <Eye className="icon-responsive-sm" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>View Details</TooltipContent>
                                    </Tooltip>

                                    {canManagePurchaseOrders && (
                                      <DropdownMenu>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <DropdownMenuTrigger asChild>
                                              <Button
                                                variant="ghost"
                                                size="icon"
                                                className="btn-action"
                                                aria-label={`More actions for ${order.poNumber}`}
                                                data-testid={`button-actions-order-${order.id}`}
                                              >
                                                <MoreVertical className="icon-responsive-sm" />
                                              </Button>
                                            </DropdownMenuTrigger>
                                          </TooltipTrigger>
                                          <TooltipContent>More Actions</TooltipContent>
                                        </Tooltip>
                                        <DropdownMenuContent align="end" className="w-48">
                                          <DropdownMenuItem onClick={() => setEditPurchaseOrderId(order.id)}>
                                            <Edit size={14} className="mr-2" />
                                            Edit Purchase Order
                                          </DropdownMenuItem>
                                          <DropdownMenuItem disabled={emailingId === order.id} onClick={() => emailOrder(order.id)}>
                                            <Mail size={14} className="mr-2" />
                                            {emailingId === order.id ? "Sending..." : "Email Purchase Order"}
                                          </DropdownMenuItem>
                                          <DropdownMenuSeparator />
                                          <DropdownMenuItem
                                            className="text-destructive focus:text-destructive"
                                            onClick={() => setOrderToDelete(order)}
                                            disabled={deletePurchaseOrderMutation.isPending}
                                          >
                                            <Trash2 size={14} className="mr-2" />
                                            Delete Purchase Order
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                    )}
                                  </TooltipProvider>
                                </ResponsiveTableActions>
                              </ResponsiveTableCell>
                            </ResponsiveTableRow>
                          );
                        })}
                      </ResponsiveTableBody>
                    </ResponsiveTable>
                  </div>

                  <MobileCardList>
                    {displayedOrders.map((order) => {
                      const performance = performanceFor(order);
                      const isSelected = selectedOrders.includes(order.id);
                      return (
                        <MobileCardItem key={order.id} onClick={() => handlePreview(order.id)}>
                          <div className="space-y-3">
                            <div className="flex justify-between items-start">
                              <div>
                                <p className="text-responsive-sm font-medium font-mono">{order.poNumber}</p>
                                <p className="text-responsive-xs text-muted-foreground">{order.supplier?.name || 'Unknown Supplier'}</p>
                              </div>
                              {isMultiSelectMode && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectOrder(order.id);
                                  }}
                                  className="p-1 touch-target-44"
                                  aria-label={`${isSelected ? 'Deselect' : 'Select'} ${order.poNumber}`}
                                  aria-pressed={isSelected}
                                >
                                  {isSelected ? <CheckSquare className="icon-responsive-sm text-primary" /> : <Square className="icon-responsive-sm" />}
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-3 text-responsive-xs">
                              <div>
                                <p className="text-muted-foreground">Requisition #</p>
                                <p className="font-mono">{requisitionLabel(order)}</p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">Total</p>
                                <p className="font-medium">{formatCurrency(parseFloat(order.totalAmount.toString()))}</p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">Issue Date</p>
                                <p>{issueDateLabel(order)}</p>
                              </div>
                              <div>
                                <p className="text-muted-foreground mb-1">Works Type</p>
                                {worksTypeTag(order)}
                              </div>
                              {performance && (
                                <div>
                                  <p className="text-muted-foreground">Performance</p>
                                  <PerformanceBadge performance={performance} />
                                </div>
                              )}
                              <div className="col-span-2">
                                <p className="text-muted-foreground mb-1">Email Status</p>
                                <EmailDeliveryIndicator purchaseOrderId={order.id} emailStatus={emailStatus[order.id]} className="scale-90 origin-left" />
                              </div>
                            </div>

                            <div className="flex justify-end">
                              <ResponsiveTableActions>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="btn-action"
                                  aria-label={`View ${order.poNumber}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePreview(order.id);
                                  }}
                                >
                                  <Eye className="icon-responsive-sm" />
                                </Button>
                                {canManagePurchaseOrders && (
                                  <>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="btn-action"
                                      aria-label={`Edit ${order.poNumber}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditPurchaseOrderId(order.id);
                                      }}
                                    >
                                      <Edit className="icon-responsive-sm" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="btn-action"
                                      aria-label={`Email ${order.poNumber}`}
                                      disabled={emailingId === order.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        emailOrder(order.id);
                                      }}
                                    >
                                      {emailingId === order.id ? <Loader2 className="icon-responsive-sm animate-spin" /> : <Mail className="icon-responsive-sm" />}
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="btn-action text-red-600 hover:text-red-700 hover:bg-red-50"
                                      aria-label={`Delete ${order.poNumber}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOrderToDelete(order);
                                      }}
                                      disabled={deletePurchaseOrderMutation.isPending}
                                    >
                                      <Trash2 className="icon-responsive-sm" />
                                    </Button>
                                  </>
                                )}
                              </ResponsiveTableActions>
                            </div>
                          </div>
                        </MobileCardItem>
                      );
                    })}
                  </MobileCardList>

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

        {canManagePurchaseOrders && (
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
              onEmail={canManagePurchaseOrders ? () => emailOrder(orderDetails.id) : undefined}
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
