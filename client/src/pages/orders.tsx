import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/useDebounce";
import { useLocation } from "wouter";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { PurchaseOrder as BasePurchaseOrder, Requisition, Project, Supplier } from "@shared/schema";

// Extended type to include server-added fields
type PurchaseOrder = BasePurchaseOrder & {
  approvedByName?: string | null;
  supplier?: Supplier | null;
  project?: Project | null;
};
import PurchaseOrderForm from "@/components/orders/PurchaseOrderForm";
import PurchaseOrderPreview from "@/components/orders/PurchaseOrderPreview";
import PurchaseOrderEdit from "@/components/orders/PurchaseOrderEdit";
import PurchaseOrderDeleteConfirmation from "@/components/orders/PurchaseOrderDeleteConfirmation";
import RequisitionApprovalDialog from "@/components/requisitions/RequisitionApprovalDialog";
import RequisitionViewEdit from "@/components/requisitions/RequisitionViewEdit";
import { EmailDeliveryIndicator } from "@/components/orders/EmailDeliveryIndicator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, ResponsiveTableActions, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatDate } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { PerformanceBadge } from "@/components/ui/performance-badge";
import { WorksTypeBadge } from "@/components/ui/works-type-badge";
import { calculateOrderPerformance } from "@/lib/orderPerformance";
import { StatusBadgeWithHelp } from "@/components/ui/status-badge-with-help";
import { Filter, Search, Eye, Edit, Mail, CheckCircle, Square, CheckSquare, Send, Plus, Trash2, Loader2, Download, MoreVertical } from "lucide-react";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";

export default function Orders() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [location, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState("pending");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [supplierFilter, setSupplierFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [approvedByFilter, setApprovedByFilter] = useState<string>("all");
  const [worksTypeFilter, setWorksTypeFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<number | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [selectedRequisition, setSelectedRequisition] = useState<number | null>(null);
  const [isRequisitionPreviewOpen, setIsRequisitionPreviewOpen] = useState(false);
  const [requisitionToApprove, setRequisitionToApprove] = useState<number | null>(null);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [shouldSendEmailAfterApproval, setShouldSendEmailAfterApproval] = useState(false);
  const [editPurchaseOrderId, setEditPurchaseOrderId] = useState<number | null>(null);
  const [isPurchaseOrderEditOpen, setIsPurchaseOrderEditOpen] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<PurchaseOrder | null>(null);
  const [isDeleteConfirmationOpen, setIsDeleteConfirmationOpen] = useState(false);
  const [selectedOrders, setSelectedOrders] = useState<number[]>([]);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [displayedCount, setDisplayedCount] = useState(100);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const tableContainerRef = useRef<HTMLDivElement>(null);
  
  // Smart auto-refresh with balanced performance (2 minutes)
  useAutoRefresh({ 
    queryKey: '/api/purchase-orders', 
    interval: 2 * 60 * 1000 // 2 minutes - balanced updates with good performance
  });
  useAutoRefresh({ 
    queryKey: '/api/purchase-orders/email-status', 
    interval: 2 * 60 * 1000 // 2 minutes for email status - balanced performance
  });

  // Check if user is finance, admin, or contracts manager (for extended permissions)
  const isFinanceOrAdmin = user?.role === 'admin' || user?.role === 'finance' || user?.role === 'contracts_manager' || user?.role === 'financial_controller';
  const canViewPurchaseOrders = user?.role === 'admin' || user?.role === 'finance' || user?.role === 'contracts_manager' || user?.role === 'requester' || user?.role === 'site_manager' || user?.role === 'project_manager' || user?.role === 'financial_controller';
  const canCreatePurchaseOrders = user?.role === 'admin' || user?.role === 'finance' || user?.role === 'financial_controller';
  const canSendEmails = user?.role === 'admin' || user?.role === 'finance' || user?.role === 'contracts_manager' || user?.role === 'requester' || user?.role === 'site_manager' || user?.role === 'project_manager' || user?.role === 'financial_controller';
  const canDeletePurchaseOrders = user?.role === 'admin' || user?.role === 'financial_controller'; // admin + FC (admin-level delete); finance cannot delete

  // Check URL for project filter parameter
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const projectId = urlParams.get('projectId');
    if (projectId && canViewPurchaseOrders) {
      setProjectFilter(projectId);
      setActiveTab("orders"); // Switch to purchase orders tab
      setShowFilters(true); // Show filters to make project filter visible
    }
  }, [location, isFinanceOrAdmin]);

  // Optimized loading - live 30-second polling, stops in background tabs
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

  // Optimized requisitions loading with smart caching
  const { data: requisitionsData, isLoading: isLoadingRequisitions } = useQuery<{
    requisitions: Requisition[];
    totalCount: number;
    statusCounts: any;
  }>({
    queryKey: ['/api/requisitions'],
    staleTime: 2 * 60 * 1000, // 2 minutes - smart caching for performance
    gcTime: 10 * 60 * 1000, // 10 minutes in memory for instant tab switching
    refetchOnWindowFocus: false, // Manual refresh via button for better control
    refetchOnMount: false, // Use cached data for instant loading
    refetchOnReconnect: true, // Only refetch when network reconnects
  });

  // Extract requisitions array from paginated response
  const requisitions = requisitionsData?.requisitions || [];

  // Memoized filtered requisitions to prevent unnecessary recalculations
  const contractsApprovedRequisitions = useMemo(
    () => requisitions.filter(req => req.status.toLowerCase() === 'contracts_approved'),
    [requisitions]
  );
  

  // Fetch order details for preview
  const { data: orderDetails, isLoading: isLoadingDetails } = useQuery({
    queryKey: ['/api/purchase-orders', selectedOrder],
    queryFn: async () => {
      if (!selectedOrder) return null;
      const response = await fetch(`/api/purchase-orders/${selectedOrder}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch purchase order: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: selectedOrder !== null,
  });

  // Long-term caching for static data - projects and suppliers change infrequently
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
    staleTime: 15 * 60 * 1000, // 15 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes in memory
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    staleTime: 15 * 60 * 1000, // 15 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes in memory
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });


  // Fetch email delivery status for purchase orders (only for users who can view purchase orders)
  const { data: emailStatus = {} } = useQuery<Record<number, {
    status: 'sent' | 'failed' | 'pending';
    lastSentAt?: Date;
    recipient?: string;
    messageId?: string;
    errorMessage?: string;
  }>>({
    queryKey: ['/api/purchase-orders/email-status'],
    enabled: canViewPurchaseOrders,
    staleTime: 5 * 60 * 1000, // 5 minutes cache
    gcTime: 10 * 60 * 1000, // 10 minutes in memory
  });

  // Memoized purchase order filtering to prevent unnecessary recalculations
  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter(order => {
      // Search filter using debounced search term
      if (debouncedSearchTerm) {
        const searchLower = debouncedSearchTerm.toLowerCase();
        const matchesSearch = (
          order.poNumber.toLowerCase().includes(searchLower) ||
          order.requisitionId.toString().includes(searchLower) ||
          (order.supplier?.name || '').toLowerCase().includes(searchLower) ||
          (order.project?.contractNumber || '').toLowerCase().includes(searchLower) ||
          (order.project?.name || '').toLowerCase().includes(searchLower)
        );
        if (!matchesSearch) return false;
      }
      
      // Status filter
      if (statusFilter !== "all" && order.status !== statusFilter) {
        return false;
      }
      
      // Supplier filter
      if (supplierFilter !== "all") {
        if (order.supplier?.id?.toString() !== supplierFilter) {
          return false;
        }
      }
      
      // Project filter
      if (projectFilter !== "all") {
        if (order.project?.id?.toString() !== projectFilter) {
          return false;
        }
      }
      
      // Approved by filter
      if (approvedByFilter !== "all") {
        if (order.approvedById !== approvedByFilter) {
          return false;
        }
      }

      // Works type filter
      if (worksTypeFilter !== "all") {
        if ((order as any).requisition?.worksType !== worksTypeFilter) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      // Sort by date (newest first). Pending POs have no issueDate yet — fall back to createdAt.
      return new Date(b.issueDate ?? b.createdAt ?? 0).getTime() - new Date(a.issueDate ?? a.createdAt ?? 0).getTime();
    });
  }, [purchaseOrders, debouncedSearchTerm, statusFilter, supplierFilter, projectFilter, approvedByFilter, worksTypeFilter]);

  // Reset displayedCount when filters change
  useEffect(() => {
    setDisplayedCount(100);
  }, [debouncedSearchTerm, statusFilter, supplierFilter, projectFilter, approvedByFilter, worksTypeFilter]);

  const tagWorksTypeMutation = useMutation({
    mutationFn: ({ requisitionId, worksType }: { requisitionId: number; worksType: string | null }) =>
      apiRequest('PATCH', `/api/requisitions/${requisitionId}/works-type`, { worksType }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      toast({ title: "Works type updated" });
    },
    onError: () => toast({ title: "Failed to update works type", variant: "destructive" }),
  });

  // Memoized displayed orders for infinite loading
  const displayedOrders = useMemo(() => {
    return filteredOrders.slice(0, displayedCount);
  }, [filteredOrders, displayedCount]);

  // Pending POs awaiting Finance to enter into QuickBooks and issue (newest first)
  const pendingPurchaseOrders = useMemo(() => {
    return purchaseOrders
      .filter((order) => order.status === 'pending')
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
  }, [purchaseOrders]);

  // Load more function
  const loadMore = useCallback(() => {
    if (isLoadingMore || displayedCount >= filteredOrders.length) {
      return;
    }

    setIsLoadingMore(true);
    
    // Simulate async loading with small delay for smooth UX
    setTimeout(() => {
      const remainingOrders = filteredOrders.length - displayedCount;
      const nextBatch = Math.min(100, remainingOrders);
      setDisplayedCount(prev => prev + nextBatch);
      setIsLoadingMore(false);
    }, 300);
  }, [isLoadingMore, displayedCount, filteredOrders.length]);

  // Scroll detection for infinite loading
  useEffect(() => {
    const handleScroll = () => {
      if (!tableContainerRef.current || isLoadingMore || displayedCount >= filteredOrders.length) {
        return;
      }

      const container = tableContainerRef.current;
      const scrollTop = container.scrollTop;
      const scrollHeight = container.scrollHeight;
      const clientHeight = container.clientHeight;

      // Trigger load more when within 200px of bottom
      if (scrollTop + clientHeight >= scrollHeight - 200) {
        loadMore();
      }
    };

    const container = tableContainerRef.current;
    if (container) {
      container.addEventListener('scroll', handleScroll);
      return () => container.removeEventListener('scroll', handleScroll);
    }
  }, [loadMore, isLoadingMore, displayedCount, filteredOrders.length]);

  // Memoized sorted arrays for filter dropdowns to provide alphabetical ordering
  const sortedSuppliers = useMemo(() => {
    return [...suppliers].sort((a, b) => {
      const nameA = (a.name || '').toLowerCase();
      const nameB = (b.name || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }, [suppliers]);

  const sortedProjects = useMemo(() => {
    return [...projects].sort((a, b) => {
      const nameA = (a.name || '').toLowerCase();
      const nameB = (b.name || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }, [projects]);

  const sortedApprovers = useMemo(() => {
    // Extract unique approvers from purchase orders (they now include approvedByName)
    const approverMap = new Map<string, string>();
    
    purchaseOrders.forEach(order => {
      if (order.approvedById && order.approvedByName && order.approvedByName.trim() !== '') {
        approverMap.set(order.approvedById, order.approvedByName);
      }
    });
    
    // Convert to array and sort by name
    const approvers = Array.from(approverMap.entries()).map(([id, name]) => ({ id, name }));
    
    return approvers.sort((a, b) => {
      const nameA = (a.name || '').toLowerCase();
      const nameB = (b.name || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }, [purchaseOrders]);

  // Generate PDF mutation
  const generatePdfMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const response = await apiRequest("GET", `/api/purchase-orders/${orderId}/pdf`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PO-${orderId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
    onError: (error: Error) => {
      toast({
        title: "Error generating PDF",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Generate WCS export mutation
  const generateWCSMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const response = await apiRequest("GET", `/api/purchase-orders/${orderId}/wcs-export`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PO-${orderId}_WCS_Export.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
    onSuccess: () => {
      toast({
        title: "WCS Export Generated",
        description: "Excel file has been downloaded successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error generating WCS export",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Email PO mutation (single) - with immediate feedback
  const emailPurchaseOrderMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/purchase-orders/${id}/email`);
      const data = await res.json();
      
      // Check if response indicates failure
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || "Failed to send email");
      }
      
      return data;
    },
    onSuccess: (data) => {
      toast({
        title: "Email queued",
        description: `Sending the purchase order to ${data.recipientName || 'supplier'} in the background.`,
        variant: "default",
      });

      // Invalidate email status so the indicator updates when the queue finishes
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
    },
    onError: (error: any) => {
      // Show detailed error message to help users understand the issue
      const errorMessage = error.message || "Failed to send purchase order email.";
      toast({
        title: "Email failed",
        description: errorMessage,
        variant: "destructive",
        duration: 7000, // Show longer for important errors
      });
    },
  });

  // Delete purchase order mutation with audit trail
  const deletePurchaseOrderMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: number; reason: string }) => {
      return apiRequest("DELETE", `/api/purchase-orders/${id}`, { reason });
    },
    onSuccess: (data) => {
      toast({
        title: "Purchase order deleted",
        description: `Purchase order has been deleted and the requisition has been reverted to pending status. Audit trail recorded.`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      setOrderToDelete(null);
      setIsDeleteConfirmationOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Delete failed",
        description: error.message || "Failed to delete purchase order.",
        variant: "destructive",
      });
    },
  });

  // Issue a Pending PO — Finance confirms the item has been entered into QuickBooks
  const issuePoMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/purchase-orders/${id}/issue`);
      return res.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Purchase order issued",
        description: `${data?.poNumber || 'Purchase order'} has been issued. The requisition is now complete.`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Issue failed",
        description: error.message || "Failed to issue purchase order.",
        variant: "destructive",
      });
    },
  });

  // Bulk email PO mutation (multiple) - with immediate feedback
  const bulkEmailMutation = useMutation({
    mutationFn: async (orderIds: number[]) => {
      // Show immediate feedback
      toast({
        title: "Emails queuing...",
        description: `${orderIds.length} purchase orders are being queued for sending.`,
        variant: "default",
      });
      
      // Clear selection immediately
      setSelectedOrders([]);
      setIsMultiSelectMode(false);
      
      // Queue emails in background
      setTimeout(async () => {
        try {
          const res = await apiRequest("POST", `/api/purchase-orders/bulk-email`, { orderIds });
          const data = await res.json();
          
          toast({
            title: "Emails queued",
            description: `${data.queued} purchase orders have been queued for sending. ${data.failed || 0} failed.`,
          });
        } catch (error) {
          toast({
            title: "Bulk email failed",
            description: error instanceof Error ? error.message : "Failed to queue bulk emails.",
            variant: "destructive",
          });
        }
      }, 100);
      
      return { success: true };
    },
    onSuccess: () => {
      // This executes immediately
    },
    onError: (error: Error) => {
      toast({
        title: "Bulk email failed",
        description: error.message || "Failed to queue bulk emails.",
        variant: "destructive",
      });
    },
  });

  // Handle preview
  const handlePreview = (orderId: number) => {
    setSelectedOrder(orderId);
    setIsPreviewOpen(true);
  };

  const handleClosePreview = () => {
    setIsPreviewOpen(false);
    setSelectedOrder(null);
  };

  // Handle requisition preview
  const handleViewRequisition = (requisitionId: number) => {
    setSelectedRequisition(requisitionId);
    setIsRequisitionPreviewOpen(true);
  };

  const handleCloseRequisitionPreview = () => {
    setIsRequisitionPreviewOpen(false);
    setSelectedRequisition(null);
  };

  // Handle approve requisition
  const handleApproveRequisition = (requisitionId: number) => {
    setRequisitionToApprove(requisitionId);
    setShouldSendEmailAfterApproval(false);
    setShowApprovalDialog(true);
  };

  // Handle approve requisition with email
  const handleApproveRequisitionWithEmail = (requisitionId: number) => {
    setRequisitionToApprove(requisitionId);
    setShouldSendEmailAfterApproval(true);
    setShowApprovalDialog(true);
  };

  const handleCloseApprovalDialog = () => {
    setShowApprovalDialog(false);
    setRequisitionToApprove(null);
    setShouldSendEmailAfterApproval(false);
  };

  // Handle edit purchase order
  const handleEditPurchaseOrder = (orderId: number) => {
    setEditPurchaseOrderId(orderId);
    setIsPurchaseOrderEditOpen(true);
  };

  const handleClosePurchaseOrderEdit = () => {
    setIsPurchaseOrderEditOpen(false);
    setEditPurchaseOrderId(null);
  };

  // Handle delete purchase order (for finance/admin only)
  const handleDeletePurchaseOrder = (order: PurchaseOrder) => {
    setOrderToDelete(order);
    setIsDeleteConfirmationOpen(true);
  };

  // Handle delete confirmation
  const handleDeleteConfirmation = (reason: string) => {
    if (orderToDelete) {
      deletePurchaseOrderMutation.mutate({ id: orderToDelete.id, reason });
    }
  };

  // Handle delete cancellation
  const handleDeleteCancel = () => {
    setOrderToDelete(null);
    setIsDeleteConfirmationOpen(false);
  };

  // Multi-select handlers
  const handleSelectOrder = (orderId: number) => {
    setSelectedOrders(prev => 
      prev.includes(orderId) 
        ? prev.filter(id => id !== orderId)
        : [...prev, orderId]
    );
  };

  const handleSelectAll = () => {
    setSelectedOrders(displayedOrders.map(order => order.id));
  };

  const handleDeselectAll = () => {
    setSelectedOrders([]);
  };

  const handleBulkEmail = () => {
    if (selectedOrders.length > 0) {
      bulkEmailMutation.mutate(selectedOrders);
    }
  };

  // Excel export function - exports itemized data (one row per item)
  const handleExcelExport = async () => {
    // Determine which orders to export: selected orders or all filtered orders
    const ordersToExport = isMultiSelectMode && selectedOrders.length > 0
      ? purchaseOrders.filter(order => selectedOrders.includes(order.id))
      : filteredOrders;

    if (ordersToExport.length === 0) {
      toast({
        title: "No orders to export",
        description: "Please select orders or adjust your filters.",
        variant: "destructive"
      });
      return;
    }

    try {
      // Fetch itemized export data from API
      const orderIds = ordersToExport.map(o => o.id).join(',');
      const response = await fetch(`/api/purchase-orders/export-items?ids=${orderIds}`, {
        credentials: 'include'
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch export data');
      }
      
      const itemizedData = await response.json();
      
      if (itemizedData.length === 0) {
        toast({
          title: "No items to export",
          description: "The selected orders have no items.",
          variant: "destructive"
        });
        return;
      }

      // Prepare data for Excel - one row per item
      const excelData = itemizedData.map((row: any) => ({
        'PO Number': row.poNumber,
        'Status': row.poStatus,
        'Issue Date': formatDate(row.issueDate),
        'Project': row.projectName,
        'Supplier': row.supplierName,
        'Requisition Number': row.requisitionNumber,
        'Item Description': row.itemDescription,
        'Quantity': row.quantity,
        'Unit': row.unit,
        'Unit Price': `£${parseFloat(row.unitPrice || 0).toFixed(2)}`,
        'Line Total': `£${parseFloat(row.lineTotal || 0).toFixed(2)}`,
        'PO Total': `£${parseFloat(row.poTotal || 0).toFixed(2)}`,
        'Approved By': row.approvedBy,
      }));

      // Lazy-load xlsx so it ships as its own chunk (≈200KB gzip)
      const XLSX = await import('xlsx');

      // Create worksheet
      const worksheet = XLSX.utils.json_to_sheet(excelData);
      
      // Auto-size columns
      const columnWidths = [
        { wch: 12 }, // PO Number
        { wch: 10 }, // Status
        { wch: 12 }, // Issue Date
        { wch: 25 }, // Project
        { wch: 25 }, // Supplier
        { wch: 18 }, // Requisition Number
        { wch: 40 }, // Item Description
        { wch: 10 }, // Quantity
        { wch: 10 }, // Unit
        { wch: 12 }, // Unit Price
        { wch: 12 }, // Line Total
        { wch: 12 }, // PO Total
        { wch: 20 }, // Approved By
      ];
      worksheet['!cols'] = columnWidths;

      // Create workbook
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Purchase Orders');

      // Generate filename with date
      const date = new Date().toISOString().split('T')[0];
      const filename = isMultiSelectMode && selectedOrders.length > 0
        ? `PO_Items_Export_Selected_${date}.xlsx`
        : `PO_Items_Export_${date}.xlsx`;

      // Download
      XLSX.writeFile(workbook, filename);

      toast({
        title: "Export successful",
        description: `${itemizedData.length} item rows from ${ordersToExport.length} purchase orders exported to Excel.`,
      });
    } catch (error) {
      console.error('Excel export error:', error);
      toast({
        title: "Export failed",
        description: "Failed to export purchase orders. Please try again.",
        variant: "destructive"
      });
    }
  };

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
          <HelpTooltip
            content={HELP_CONTENT.processes.purchaseOrderFlow}
            side="right"
          />
        </div>
        {canCreatePurchaseOrders && (
          <Button onClick={() => setIsFormOpen(true)} className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            Create Purchase Order
          </Button>
        )}
      </div>
      
      {/* Procurement Process Overview */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 sm:p-4">
        <div className="flex items-start gap-2">
          <div className="flex-shrink-0">
            <HelpTooltip 
              content={HELP_CONTENT.processes.approvalWorkflow}
              side="right"
            />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-medium text-blue-900 mb-1">Procurement Process Overview</h3>
            <p className="text-xs sm:text-sm text-blue-800">
              {HELP_CONTENT.processes.requisitionFlow}
            </p>
          </div>
        </div>
      </div>
      
      <Tabs defaultValue={canViewPurchaseOrders ? "orders" : "pending"} value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="mb-4 w-full sm:w-auto grid grid-cols-1 sm:grid-cols-auto sm:flex h-auto sm:h-10 gap-1 sm:gap-0">
          {/* Finance/Admin/Operations can see purchase orders */}
          {canViewPurchaseOrders && (
            <TabsTrigger value="orders" className="text-xs sm:text-sm py-2 sm:py-1.5">Purchase Orders</TabsTrigger>
          )}
          
          {/* Finance/Admin: Pending POs auto-created at FC approval, awaiting QuickBooks entry + issue */}
          {isFinanceOrAdmin && (
            <TabsTrigger value="pending-po" className="text-xs sm:text-sm py-2 sm:py-1.5">
              <span>Pending PO</span>
              <span className="ml-1 sm:ml-2 inline-flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full bg-primary text-xs text-white">
                {pendingPurchaseOrders.length}
              </span>
            </TabsTrigger>
          )}

          {/* Finance/Admin can see all pending requisitions */}
          {isFinanceOrAdmin && (
            <TabsTrigger value="pending" className="text-xs sm:text-sm py-2 sm:py-1.5">
              <span className="hidden sm:inline">Ready for PO</span>
              <span className="sm:hidden">Ready for PO</span>
              <span className="ml-1 sm:ml-2 inline-flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full bg-primary text-xs text-white">
                {contractsApprovedRequisitions.length}
              </span>
            </TabsTrigger>
          )}

        </TabsList>

        {/* Purchase Orders Tab - For Admin/Finance/Operations */}
        {canViewPurchaseOrders && (
          <TabsContent value="orders" className="space-y-3 sm:space-y-4">
          {/* Purchase Orders Filters */}
          <div className="bg-white rounded-lg shadow p-3 sm:p-4">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button 
                  variant={showFilters ? "default" : "outline"} 
                  className="flex items-center gap-2 text-xs sm:text-sm"
                  onClick={() => setShowFilters(!showFilters)}
                >
                  <Filter className="h-3 w-3 sm:h-4 sm:w-4" />
                  Filter
                </Button>
                
                {canSendEmails && (
                  <Button 
                    variant={isMultiSelectMode ? "default" : "outline"} 
                    className="flex items-center gap-2 text-xs sm:text-sm"
                    onClick={() => {
                      setIsMultiSelectMode(!isMultiSelectMode);
                      if (!isMultiSelectMode) {
                        setSelectedOrders([]);
                      }
                    }}
                  >
                    {isMultiSelectMode ? <CheckSquare className="h-3 w-3 sm:h-4 sm:w-4" /> : <Square className="h-3 w-3 sm:h-4 sm:w-4" />}
                    <span className="hidden sm:inline">Multi-Select</span>
                    <span className="sm:hidden">Multi</span>
                  </Button>
                )}
                
                {isMultiSelectMode && selectedOrders.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm text-muted-foreground">
                      {selectedOrders.length} selected
                    </span>
                    <Button 
                      size="sm" 
                      className="flex items-center gap-2 text-xs sm:text-sm"
                      onClick={handleBulkEmail}
                      disabled={false}
                    >
                      <Send className="h-3 w-3 sm:h-4 sm:w-4" />
                      <span className="hidden sm:inline">Email Selected</span>
                      <span className="sm:hidden">Email</span>
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline"
                      className="flex items-center gap-2 text-xs sm:text-sm"
                      onClick={handleExcelExport}
                      data-testid="button-export-selected"
                    >
                      <Download className="h-3 w-3 sm:h-4 sm:w-4" />
                      <span className="hidden sm:inline">Export</span>
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={handleDeselectAll}
                      className="text-xs sm:text-sm"
                    >
                      Clear
                    </Button>
                  </div>
                )}
                
                {/* Export button when not in multi-select mode - exports filtered results */}
                {!isMultiSelectMode && filteredOrders.length > 0 && (
                  <Button 
                    variant="outline" 
                    size="sm"
                    className="flex items-center gap-2 text-xs sm:text-sm"
                    onClick={handleExcelExport}
                    data-testid="button-export-filtered"
                  >
                    <Download className="h-3 w-3 sm:h-4 sm:w-4" />
                    <span className="hidden sm:inline">Export to Excel</span>
                    <span className="sm:hidden">Export</span>
                  </Button>
                )}
              </div>
              
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Search orders..." 
                  className="pl-10"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            
            {/* Filter Controls */}
            {showFilters && (
              <div className="border-t pt-4 mt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Status
                    </label>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="All statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="issued">Issued</SelectItem>
                        <SelectItem value="received">Received</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="cancelled">Cancelled</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Supplier
                    </label>
                    <Select value={supplierFilter} onValueChange={setSupplierFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="All suppliers" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Suppliers</SelectItem>
                        {sortedSuppliers.map((supplier) => (
                          <SelectItem key={supplier.id} value={supplier.id.toString()}>
                            {supplier.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Project
                    </label>
                    <Select value={projectFilter} onValueChange={setProjectFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="All projects" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Projects</SelectItem>
                        {sortedProjects.map((project) => (
                          <SelectItem key={project.id} value={project.id.toString()}>
                            {project.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Approved By
                    </label>
                    <Select value={approvedByFilter} onValueChange={setApprovedByFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="All users" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Users</SelectItem>
                        {sortedApprovers.map((approver) => (
                          <SelectItem key={approver.id} value={approver.id}>
                            {approver.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">
                      Works Type
                    </label>
                    <Select value={worksTypeFilter} onValueChange={setWorksTypeFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="All types" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Works Types</SelectItem>
                        <SelectItem value="normal_works">Normal Works</SelectItem>
                        <SelectItem value="ce">CE</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-end">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setStatusFilter("all");
                        setSupplierFilter("all");
                        setProjectFilter("all");
                        setApprovedByFilter("all");
                        setWorksTypeFilter("all");
                        setSearchTerm("");
                      }}
                    >
                      Clear Filters
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
          
          {/* Purchase Orders Table */}
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div 
              ref={tableContainerRef} 
              className="max-h-[70vh] overflow-y-auto"
              style={{ scrollbarWidth: 'thin' }}
            >
            <div className="px-4 py-5 sm:px-6 border-b border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-medium text-foreground">All Purchase Orders</h3>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span>Showing {displayedOrders.length} of {filteredOrders.length} orders</span>
                  {(statusFilter !== "all" || supplierFilter !== "all" || projectFilter !== "all" || approvedByFilter !== "all" || worksTypeFilter !== "all" || searchTerm) && (
                    <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-xs">
                      Filtered
                    </span>
                  )}
                </div>
              </div>
            </div>
            {isLoading ? (
              <>
                {/* Desktop skeleton */}
                <div className="hidden sm:block p-4">
                  <LoadingTableRows rowCount={8} columnCount={7} />
                </div>
                {/* Mobile skeleton */}
                <div className="block sm:hidden p-4">
                  <LoadingCardGrid cardCount={4} />
                </div>
              </>
            ) : filteredOrders.length > 0 ? (
              <>
                {/* Desktop Table */}
                <div className="hidden sm:block">
                  <ResponsiveTable>
                    <ResponsiveTableHeader>
                      <ResponsiveTableRow>
                        {isMultiSelectMode && (
                          <ResponsiveTableHeaderCell essential className="w-12">
                            <button
                              onClick={selectedOrders.length === displayedOrders.length ? handleDeselectAll : handleSelectAll}
                              className="p-1 touch-target-44"
                            >
                              {selectedOrders.length === displayedOrders.length ? 
                                <CheckSquare className="icon-responsive-sm" /> : 
                                <Square className="icon-responsive-sm" />
                              }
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
                        // Find the related requisition to get delivery date and creation date
                        const relatedRequisition = requisitions?.find(req => req.id === order.requisitionId);
                        const performance = relatedRequisition && relatedRequisition.createdAt && relatedRequisition.deliveryDate
                          ? calculateOrderPerformance(relatedRequisition.createdAt, relatedRequisition.deliveryDate)
                          : null;
                        
                        return (
                          <ResponsiveTableRow key={order.id}>
                            {isMultiSelectMode && (
                              <ResponsiveTableCell essential>
                                <button
                                  onClick={() => handleSelectOrder(order.id)}
                                  className="p-1 touch-target-44"
                                >
                                  {selectedOrders.includes(order.id) ? 
                                    <CheckSquare className="icon-responsive-sm text-primary" /> : 
                                    <Square className="icon-responsive-sm" />
                                  }
                                </button>
                              </ResponsiveTableCell>
                            )}
                            <ResponsiveTableCell essential className="font-medium font-mono text-truncate-responsive">{order.poNumber}</ResponsiveTableCell>
                            <ResponsiveTableCell hideOnMobile className="font-mono">{order.requisitionId}</ResponsiveTableCell>
                            <ResponsiveTableCell essential className="font-medium text-truncate-responsive">
                              {order.supplier?.name || 'Unknown'}
                            </ResponsiveTableCell>
                            <ResponsiveTableCell hideOnMobile onClick={(e: React.MouseEvent) => e.stopPropagation()}>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button className="cursor-pointer hover:opacity-80 transition-opacity">
                                    <WorksTypeBadge worksType={(order as any).requisition?.worksType} />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start">
                                  <DropdownMenuItem onClick={() => order.requisitionId && tagWorksTypeMutation.mutate({ requisitionId: order.requisitionId, worksType: 'normal_works' })}>Normal Works</DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => order.requisitionId && tagWorksTypeMutation.mutate({ requisitionId: order.requisitionId, worksType: 'ce' })}>CE</DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => order.requisitionId && tagWorksTypeMutation.mutate({ requisitionId: order.requisitionId, worksType: null })}>Clear</DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </ResponsiveTableCell>
                            <ResponsiveTableCell hideOnTablet className="font-mono">
                              {order.project?.contractNumber || 'N/A'}
                            </ResponsiveTableCell>
                            <ResponsiveTableCell hideOnMobile>{formatDate(order.issueDate)}</ResponsiveTableCell>
                            <ResponsiveTableCell essential className="font-medium">{formatCurrency(parseFloat(order.totalAmount.toString()))}</ResponsiveTableCell>

                            <ResponsiveTableCell hideOnMobile className="min-w-[140px]">
                              <EmailDeliveryIndicator 
                                purchaseOrderId={order.id}
                                emailStatus={emailStatus[order.id]}
                              />
                            </ResponsiveTableCell>
                            <ResponsiveTableCell hideOnTablet>
                              {performance ? (
                                <PerformanceBadge performance={performance} />
                              ) : (
                                <span className="text-xs text-muted-foreground">N/A</span>
                              )}
                            </ResponsiveTableCell>
                            <ResponsiveTableCell essential className="text-right action-column-fixed">
                              <ResponsiveTableActions>
                                <TooltipProvider>
                                  {/* Primary Action: View Details (always visible) */}
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="btn-action"
                                        onClick={() => handlePreview(order.id)}
                                        data-testid={`button-preview-order-${order.id}`}
                                      >
                                        <Eye className="icon-responsive-sm" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>View Details</TooltipContent>
                                  </Tooltip>

                                  {/* Secondary Actions: Dropdown Menu */}
                                  <DropdownMenu>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <DropdownMenuTrigger asChild>
                                          <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="btn-action"
                                            data-testid={`button-actions-order-${order.id}`}
                                          >
                                            <MoreVertical className="icon-responsive-sm" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                      </TooltipTrigger>
                                      <TooltipContent>More Actions</TooltipContent>
                                    </Tooltip>
                                    <DropdownMenuContent align="end" className="w-48">
                                      {/* Edit action */}
                                      {isFinanceOrAdmin && (
                                        <DropdownMenuItem onClick={() => handleEditPurchaseOrder(order.id)}>
                                          <Edit size={14} className="mr-2" />
                                          Edit Purchase Order
                                        </DropdownMenuItem>
                                      )}

                                      {/* Email action */}
                                      {canSendEmails && (
                                        <DropdownMenuItem onClick={() => emailPurchaseOrderMutation.mutate(order.id)}>
                                          <Mail size={14} className="mr-2" />
                                          Email Purchase Order
                                        </DropdownMenuItem>
                                      )}

                                      {/* Separator before destructive actions */}
                                      {canDeletePurchaseOrders && (
                                        <>
                                          <DropdownMenuSeparator />
                                          <DropdownMenuItem 
                                            className="text-destructive focus:text-destructive"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleDeletePurchaseOrder(order);
                                            }}
                                            disabled={deletePurchaseOrderMutation.isPending}
                                          >
                                            <Trash2 size={14} className="mr-2" />
                                            Delete Purchase Order
                                          </DropdownMenuItem>
                                        </>
                                      )}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </TooltipProvider>
                              </ResponsiveTableActions>
                            </ResponsiveTableCell>
                          </ResponsiveTableRow>
                        );
                      })}
                    </ResponsiveTableBody>
                  </ResponsiveTable>
                </div>

                {/* Mobile Card View */}
                <MobileCardList>
                  {displayedOrders.map((order) => {
                    const relatedRequisition = requisitions?.find(req => req.id === order.requisitionId);
                    const performance = relatedRequisition && relatedRequisition.createdAt && relatedRequisition.deliveryDate
                      ? calculateOrderPerformance(relatedRequisition.createdAt, relatedRequisition.deliveryDate)
                      : null;
                    
                    return (
                      <MobileCardItem key={order.id} onClick={() => handlePreview(order.id)}>
                        <div className="space-y-3">
                          <div className="flex justify-between items-start">
                            <div>
                              <p className="text-responsive-sm font-medium font-mono">{order.poNumber}</p>
                              <p className="text-responsive-xs text-muted-foreground">
                                {order.supplier?.name || 'Unknown Supplier'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {isMultiSelectMode && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectOrder(order.id);
                                  }}
                                  className="p-1 touch-target-44"
                                >
                                  {selectedOrders.includes(order.id) ? 
                                    <CheckSquare className="icon-responsive-sm text-primary" /> : 
                                    <Square className="icon-responsive-sm" />
                                  }
                                </button>
                              )}
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-3 text-responsive-xs">
                            <div>
                              <p className="text-muted-foreground">Requisition #</p>
                              <p className="font-mono">{order.requisitionId}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Total</p>
                              <p className="font-medium">{formatCurrency(parseFloat(order.totalAmount.toString()))}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Issue Date</p>
                              <p>{formatDate(order.issueDate)}</p>
                            </div>
                            <div onClick={(e) => e.stopPropagation()}>
                              <p className="text-muted-foreground mb-1">Works Type</p>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button className="cursor-pointer hover:opacity-80 transition-opacity">
                                    <WorksTypeBadge worksType={(order as any).requisition?.worksType} />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start">
                                  <DropdownMenuItem onClick={() => order.requisitionId && tagWorksTypeMutation.mutate({ requisitionId: order.requisitionId, worksType: 'normal_works' })}>Normal Works</DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => order.requisitionId && tagWorksTypeMutation.mutate({ requisitionId: order.requisitionId, worksType: 'ce' })}>CE</DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => order.requisitionId && tagWorksTypeMutation.mutate({ requisitionId: order.requisitionId, worksType: null })}>Clear</DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                            {performance && (
                              <div>
                                <p className="text-muted-foreground">Performance</p>
                                <PerformanceBadge performance={performance} />
                              </div>
                            )}
                            <div className="col-span-2">
                              <p className="text-muted-foreground mb-1">Email Status</p>
                              <EmailDeliveryIndicator 
                                purchaseOrderId={order.id}
                                emailStatus={emailStatus[order.id]}
                                className="scale-90 origin-left"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end">
                            <ResponsiveTableActions>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="btn-action"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePreview(order.id);
                                }}
                              >
                                <Eye className="icon-responsive-sm" />
                              </Button>
                              {isFinanceOrAdmin && (
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="btn-action"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEditPurchaseOrder(order.id);
                                  }}
                                >
                                  <Edit className="icon-responsive-sm" />
                                </Button>
                              )}
                              {canSendEmails && (
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="btn-action"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    emailPurchaseOrderMutation.mutate(order.id);
                                  }}
                                >
                                  <Mail className="icon-responsive-sm" />
                                </Button>
                              )}
                              {canDeletePurchaseOrders && (
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="btn-action text-red-600 hover:text-red-700 hover:bg-red-50"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeletePurchaseOrder(order);
                                  }}
                                  disabled={deletePurchaseOrderMutation.isPending}
                                >
                                  <Trash2 className="icon-responsive-sm" />
                                </Button>
                              )}
                            </ResponsiveTableActions>
                          </div>
                        </div>
                      </MobileCardItem>
                    );
                  })}
                </MobileCardList>
              
              {/* Loading indicator for more items */}
              {isLoadingMore && (
                <div className="p-4 text-center border-t">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-sm text-muted-foreground">Loading more orders...</span>
                  </div>
                </div>
              )}
              
              {/* Load More Button - fallback */}
              {!isLoadingMore && displayedCount < filteredOrders.length && (
                <div className="p-4 text-center border-t">
                  <Button 
                    variant="outline" 
                    onClick={loadMore}
                    className="w-full sm:w-auto"
                  >
                    Load More Orders ({filteredOrders.length - displayedCount} remaining)
                  </Button>
                </div>
              )}
              </>
            ) : (
              <div className="p-8 text-center">
                <h3 className="text-lg font-medium mb-2">No Purchase Orders Found</h3>
                <p className="text-muted-foreground mb-4">
                  {searchTerm
                    ? "Try adjusting your search terms."
                    : "No purchase orders have been created yet."}
                </p>
              </div>
            )}
            </div>
          </div>
        </TabsContent>
        )}

        {/* Finance/Admin Tab: Pending POs awaiting QuickBooks entry + issue */}
        {isFinanceOrAdmin && (
          <TabsContent value="pending-po" className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">Pending Purchase Orders</h2>
            </div>
            <p className="text-sm text-muted-foreground -mt-2">
              Read the Financial Controller's allocation note, enter the item into QuickBooks against the correct code, then issue the PO to complete the requisition.
            </p>

            {isLoading ? (
              <div className="bg-white rounded-lg shadow p-4">
                <LoadingCardGrid cardCount={4} />
              </div>
            ) : pendingPurchaseOrders.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
                {pendingPurchaseOrders.map((order) => (
                  <div key={order.id} className="bg-white rounded-lg shadow p-4 flex flex-col gap-3" data-testid={`card-pending-po-${order.id}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono font-medium">{order.poNumber}</p>
                        <p className="text-sm text-muted-foreground">
                          {order.supplier?.name || 'Unknown Supplier'} · {order.project?.name || `Project ${order.project?.id ?? ''}`}
                        </p>
                      </div>
                      <StatusBadge status={order.status} />
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Total</span>
                      <span className="font-medium">{formatCurrency(Number(order.totalAmount))}</span>
                    </div>

                    {order.financialControllerNote && (
                      <div className="rounded-md border-l-4 border-primary bg-primary/5 p-3">
                        <p className="text-xs font-semibold text-primary mb-1">Financial Controller note for Finance</p>
                        <p className="text-sm whitespace-pre-wrap">{order.financialControllerNote}</p>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 mt-auto pt-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedOrder(order.id);
                          setIsPreviewOpen(true);
                        }}
                        data-testid={`button-view-pending-po-${order.id}`}
                      >
                        <Eye className="h-4 w-4 mr-1" /> View
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => issuePoMutation.mutate(order.id)}
                        disabled={issuePoMutation.isPending}
                        data-testid={`button-issue-po-${order.id}`}
                      >
                        <CheckCircle className="h-4 w-4 mr-1" />
                        Issue PO / Mark entered in QuickBooks
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow p-8 text-center text-muted-foreground">
                No pending purchase orders. New Pending POs appear here automatically when a Financial Controller approves a requisition.
              </div>
            )}
          </TabsContent>
        )}

        {/* Finance/Admin Tab for pending requisitions */}
        {isFinanceOrAdmin && (
          <TabsContent value="pending" className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">Contracts Approved - Ready for PO</h2>
            </div>

            {isLoadingRequisitions ? (
              <div className="bg-white rounded-lg shadow p-4">
                <LoadingTableRows rowCount={5} columnCount={6} />
              </div>
            ) : contractsApprovedRequisitions.length > 0 ? (
              <div className="bg-white rounded-lg shadow overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Requisition #</TableHead>
                      <TableHead>Project</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Request Date</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contractsApprovedRequisitions.map((req) => (
                      <TableRow key={req.id}>
                        <TableCell className="font-medium">{req.requisitionNumber}</TableCell>
                        <TableCell>
                          {projects.find((p: Project) => p.id === req.projectId)?.name || `Project ${req.projectId}`}
                        </TableCell>
                        <TableCell>
                          {suppliers.find((s: Supplier) => s.id === req.supplierId)?.name || `Supplier ${req.supplierId}`}
                        </TableCell>
                        <TableCell>{formatDate(req.requestDate)}</TableCell>
                        <TableCell>{formatCurrency(parseFloat(req.totalAmount.toString()))}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleViewRequisition(req.id)}
                              className="flex items-center"
                            >
                              <Eye className="h-4 w-4 mr-1" />
                              View
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleApproveRequisition(req.id)}
                              className="flex items-center"
                            >
                              <CheckCircle className="h-4 w-4 mr-1" />
                              Process
                            </Button>
                            <Button
                              variant="default"
                              size="sm"
                              onClick={() => handleApproveRequisitionWithEmail(req.id)}
                              className="flex items-center"
                            >
                              <Send className="h-4 w-4 mr-1" />
                              Process & Email
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-8 border rounded-md bg-white shadow">
                <p className="text-muted-foreground">No contracts-approved requisitions ready for PO creation.</p>
              </div>
            )}
          </TabsContent>
        )}

      </Tabs>

      {/* Create Purchase Order Form */}
      <PurchaseOrderForm isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} />
      
      {/* Purchase Order Preview Dialog */}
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
              onEmail={isFinanceOrAdmin ? () => {
                toast({
                  title: "Sending email...",
                  description: "Emailing purchase order to supplier",
                });
                emailPurchaseOrderMutation.mutate(orderDetails.id);
              } : undefined}
            />
          ) : (
            <p className="text-muted-foreground">Could not load purchase order details.</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Approval Dialog */}
      <RequisitionApprovalDialog 
        isOpen={showApprovalDialog} 
        onClose={handleCloseApprovalDialog} 
        requisitionId={requisitionToApprove} 
        shouldSendEmail={shouldSendEmailAfterApproval}
      />

      {/* Requisition Preview Dialog */}
      <Dialog open={isRequisitionPreviewOpen} onOpenChange={setIsRequisitionPreviewOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Requisition Details</DialogTitle>
          </DialogHeader>
          {selectedRequisition && (
            <RequisitionViewEdit 
              requisitionId={selectedRequisition} 
              onClose={handleCloseRequisitionPreview}
              allowEdit={isFinanceOrAdmin}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Purchase Order Edit Dialog */}
      <Dialog open={isPurchaseOrderEditOpen} onOpenChange={setIsPurchaseOrderEditOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Purchase Order</DialogTitle>
          </DialogHeader>
          {editPurchaseOrderId && (
            <PurchaseOrderEdit 
              purchaseOrderId={editPurchaseOrderId} 
              onClose={handleClosePurchaseOrderEdit}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Smart Delete Confirmation Dialog */}
      {orderToDelete && (
        <PurchaseOrderDeleteConfirmation
          isOpen={isDeleteConfirmationOpen}
          onClose={handleDeleteCancel}
          onConfirm={handleDeleteConfirmation}
          purchaseOrder={orderToDelete}
          isDeleting={deletePurchaseOrderMutation.isPending}
        />
      )}
    </div>
  );
}