import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { Requisition, Project, Supplier } from "@shared/schema";
import RequisitionForm from "@/components/requisitions/RequisitionForm";
import RequisitionPreview from "@/components/requisitions/RequisitionPreview";
import RequisitionApprovalDialog from "@/components/requisitions/RequisitionApprovalDialog";
import RequisitionEdit from "@/components/requisitions/RequisitionEdit";
import RequisitionViewEditLightweight from "@/components/requisitions/RequisitionViewEditLightweight";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, ResponsiveTableActions, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatCurrency, formatDate, getStatusColor } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { PerformanceBadge } from "@/components/ui/performance-badge";
import { calculateOrderPerformance } from "@/lib/orderPerformance";
import { Plus, Search, Eye, Edit, Printer, FileText, Mail, XCircle, CheckCircle, ArrowLeft, MoreVertical, Filter } from "lucide-react";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

export default function Requisitions() {
  const [location, setLocation] = useLocation();
  const [showForm, setShowForm] = useState(false);
  const [activeTab, setActiveTab] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;
  
  const [selectedRequisition, setSelectedRequisition] = useState<number | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [requisitionToCancel, setRequisitionToCancel] = useState<Requisition | null>(null);
  const [requisitionToApprove, setRequisitionToApprove] = useState<number | null>(null);
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [editingRequisition, setEditingRequisition] = useState<number | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();

  // Debounce search term (250ms delay)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
      setCurrentPage(1); // Reset to page 1 on search
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Reset page when tab changes
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, projectFilter]);

  // Check URL params
  useEffect(() => {
    const searchParams = new URLSearchParams(location.split('?')[1]);
    
    // Check if we should show the form
    if (searchParams.has('new') && searchParams.get('new') === 'true') {
      setShowForm(true);
      // Clear the query parameter
      setLocation('/requisitions', { replace: true });
    }
    
    // Check if a status filter is specified
    if (searchParams.has('status')) {
      const status = searchParams.get('status');
      if (status === 'pending' || status === 'approved' || status === 'rejected' || status === 'all') {
        setActiveTab(status);
      }
    }
    
    // Check if a project filter is specified
    if (searchParams.has('projectId')) {
      setProjectFilter(searchParams.get('projectId'));
    } else {
      setProjectFilter(null);
    }
  }, [location, setLocation]);

  // Build query parameters for pagination
  const queryParams = new URLSearchParams();
  queryParams.set('page', currentPage.toString());
  queryParams.set('pageSize', pageSize.toString());
  if (activeTab !== 'all') {
    const statusMap: Record<string, string> = {
      'pending': 'pending',
      'ready_for_po': 'contracts_approved',
      'approved': 'approved',
      'rejected': 'rejected',
      'cancelled': 'cancelled'
    };
    queryParams.set('status', statusMap[activeTab]);
  }
  if (projectFilter) {
    queryParams.set('projectId', projectFilter);
  }
  if (debouncedSearchTerm) {
    queryParams.set('search', debouncedSearchTerm);
  }

  // Paginated requisitions with server-side filtering
  const { data: requisitionsData, isLoading } = useQuery<{
    requisitions: Requisition[];
    totalCount: number;
    statusCounts: {
      pending: number;
      contracts_approved: number;
      approved: number;
      rejected: number;
      cancelled: number;
      all: number;
    };
  }>({
    queryKey: ['/api/requisitions', currentPage, activeTab, projectFilter, debouncedSearchTerm],
    queryFn: async () => {
      const response = await apiRequest('GET', `/api/requisitions?${queryParams.toString()}`);
      return await response.json();
    },
    staleTime: 2 * 60 * 1000, // 2 minutes - smart caching for performance
    gcTime: 10 * 60 * 1000, // 10 minutes in memory for instant tab switching
    refetchOnWindowFocus: false, // Manual refresh via button for better control
    refetchOnMount: false, // Use cached data for instant loading
    refetchOnReconnect: true, // Only refetch when network reconnects
  });

  // Smart auto-refresh with balanced performance (2 minutes)
  useAutoRefresh({ 
    queryKey: ['/api/requisitions', currentPage.toString(), activeTab, projectFilter || '', debouncedSearchTerm], 
    interval: 2 * 60 * 1000 // 2 minutes - balanced updates with good performance
  });

  const requisitions = requisitionsData?.requisitions || [];
  const totalCount = requisitionsData?.totalCount || 0;
  const statusCounts = requisitionsData?.statusCounts || {
    pending: 0,
    contracts_approved: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
    all: 0
  };
  const totalPages = Math.ceil(totalCount / pageSize);
  
  // Long-term caching for static data that rarely changes
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
    staleTime: 15 * 60 * 1000, // 15 minutes - projects change infrequently
    gcTime: 30 * 60 * 1000, // 30 minutes in memory
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    staleTime: 15 * 60 * 1000, // 15 minutes - suppliers change infrequently  
    gcTime: 30 * 60 * 1000, // 30 minutes in memory
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  // Mutation for cancelling requisitions
  const cancelRequisitionMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("PUT", `/api/requisitions/${id}/status`, { status: "cancelled" });
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Requisition cancelled",
        description: "The requisition has been successfully cancelled.",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      setShowCancelDialog(false);
      setRequisitionToCancel(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error cancelling requisition",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  // Optimized requisition details with smart caching
  const { data: requisitionDetails, isLoading: isLoadingDetails } = useQuery<any>({
    queryKey: ['/api/requisitions', selectedRequisition],
    queryFn: async () => {
      if (!selectedRequisition) return null;
      console.log("Fetching details for requisition ID:", selectedRequisition);
      
      // Fetch requisition data and items in parallel using apiRequest
      const [requisitionResponse, itemsResponse] = await Promise.all([
        apiRequest('GET', `/api/requisitions/${selectedRequisition}`),
        apiRequest('GET', `/api/requisitions/${selectedRequisition}/items`)
      ]);
      
      const requisitionData = await requisitionResponse.json();
      const itemsData = await itemsResponse.json();
      
      // Combine requisition data with items
      const combined = {
        ...requisitionData,
        items: itemsData
      };
      
      console.log("Received combined requisition data with items:", combined);
      return combined;
    },
    enabled: selectedRequisition !== null
  });

  // No longer needed - server-side filtering handles this

  const handleShowForm = () => {
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
  };

  const handlePreviewRequisition = (id: number) => {
    setSelectedRequisition(id);
    setIsPreviewOpen(true);
  };

  const handleClosePreview = () => {
    setIsPreviewOpen(false);
    setSelectedRequisition(null);
  };

  // Email requisition mutation
  const emailRequisitionMutation = useMutation({
    mutationFn: async (requisitionId: number) => {
      const res = await apiRequest("POST", `/api/requisitions/${requisitionId}/email`);
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Email queued",
        description: "The requisition has been queued for sending to finance.",
        variant: "default"
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to queue email",
        description: error.message || "There was an error queuing the email. Please try again.",
        variant: "destructive"
      });
    }
  });

  const handleExportPdf = async () => {
    if (!selectedRequisition) return;
    
    try {
      // Call the PDF export endpoint and trigger a download using apiRequest
      const response = await apiRequest('GET', `/api/requisitions/${selectedRequisition}/pdf`);
      const blob = await response.blob();
      
      // Create a download link for the blob
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = `requisition-${selectedRequisition}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      
      toast({
        title: "PDF exported",
        description: "The requisition PDF has been downloaded.",
      });
    } catch (error) {
      console.error('PDF export error:', error);
      toast({
        title: "PDF Generation Failed",
        description: error instanceof Error ? error.message : "Unknown error occurred",
        variant: "destructive"
      });
    }
  };
  
  const handleEmailRequisition = () => {
    if (selectedRequisition) {
      emailRequisitionMutation.mutate(selectedRequisition);
    }
  };
  
  const handleEditRequisition = (id: number) => {
    // Open edit dialog instead of creation form
    setEditingRequisition(id);
  };
  
  const handleApproveRequisition = (id: number) => {
    setRequisitionToApprove(id);
    setShowApprovalDialog(true);
  };
  
  const handleCloseApprovalDialog = () => {
    setShowApprovalDialog(false);
    setRequisitionToApprove(null);
  };

  // Get the filtered project details if filtering by project
  const filteredProject = projectFilter ? projects.find(p => p.id === parseInt(projectFilter)) : null;

  // Get color-coded left border class based on status for quick visual scanning
  const getStatusBorderClass = (status: string) => {
    const normalizedStatus = status.toLowerCase();
    switch (normalizedStatus) {
      case 'pending':
        return 'border-l-4 border-l-yellow-500';
      case 'contracts_approved':
        return 'border-l-4 border-l-blue-500';
      case 'approved':
        return 'border-l-4 border-l-green-500';
      case 'rejected':
      case 'denied':
        return 'border-l-4 border-l-red-500';
      case 'cancelled':
        return 'border-l-4 border-l-gray-400';
      default:
        return '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          {filteredProject && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLocation('/requisitions')}
              className="flex items-center text-neutral-textLight hover:text-neutral-text"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              All Requisitions
            </Button>
          )}
          <div>
            <h1 className="text-2xl font-bold text-neutral-text">
              {filteredProject ? `${filteredProject.name} - Requisitions` : 'Purchase Requisitions'}
            </h1>
            {filteredProject && (
              <p className="text-sm text-neutral-textLight mt-1">
                {statusCounts.pending} outstanding requisition{statusCounts.pending !== 1 ? 's' : ''}
              </p>
            )}
          </div>
        </div>
        <Button className="flex items-center" onClick={handleShowForm}>
          <Plus className="mr-2 h-4 w-4" />
          New Requisition
        </Button>
      </div>
      
      {showForm ? (
        <RequisitionForm onSuccess={handleCloseForm} />
      ) : (
        <>
          {/* Tabs for filtering by status */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            {/* Desktop Filters - Inline Layout */}
            <div className="hidden md:block bg-white rounded-lg shadow p-4">
              <div className="flex justify-between items-center mb-4">
                <TabsList>
                  <TabsTrigger value="all" data-testid="tab-all">
                    All
                    {statusCounts.all > 0 && (
                      <span className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-neutral-400 text-xs text-white">
                        {statusCounts.all}
                      </span>
                    )}
                  </TabsTrigger>
                  {(user?.role === 'admin' || user?.role === 'contracts_manager') && (
                    <TabsTrigger value="pending" data-testid="tab-pending">
                      Pending Approval
                      {statusCounts.pending > 0 && (
                        <span className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-yellow-600 text-xs text-white">
                          {statusCounts.pending}
                        </span>
                      )}
                    </TabsTrigger>
                  )}
                  {(user?.role === 'admin' || user?.role === 'finance') && (
                    <TabsTrigger value="ready_for_po" data-testid="tab-ready-for-po">
                      Ready for PO
                      {statusCounts.contracts_approved > 0 && (
                        <span className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-xs text-white">
                          {statusCounts.contracts_approved}
                        </span>
                      )}
                    </TabsTrigger>
                  )}
                  <TabsTrigger value="approved" data-testid="tab-approved">
                    Approved
                    {statusCounts.approved > 0 && (
                      <span className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-green-600 text-xs text-white">
                        {statusCounts.approved}
                      </span>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="rejected" data-testid="tab-rejected">
                    Rejected
                    {statusCounts.rejected > 0 && (
                      <span className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs text-white">
                        {statusCounts.rejected}
                      </span>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="cancelled" data-testid="tab-cancelled">
                    Cancelled
                    {statusCounts.cancelled > 0 && (
                      <span className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-gray-600 text-xs text-white">
                        {statusCounts.cancelled}
                      </span>
                    )}
                  </TabsTrigger>
                </TabsList>
                
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-textLight" />
                  <Input 
                    placeholder="Search requisitions..." 
                    className="pl-10"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    data-testid="input-search-requisitions"
                  />
                </div>
              </div>
            </div>

            {/* Mobile Filters - Button with Sheet */}
            <div className="md:hidden bg-white rounded-lg shadow p-4">
              <div className="flex items-center justify-between gap-3">
                <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                  <SheetTrigger asChild>
                    <Button 
                      variant="outline" 
                      className="flex items-center gap-2"
                      data-testid="button-mobile-filters"
                    >
                      <Filter className="h-4 w-4" />
                      Filters
                      {activeTab !== 'all' && (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs text-white">
                          1
                        </span>
                      )}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="bottom" className="h-[80vh]">
                    <SheetHeader>
                      <SheetTitle>Filter Requisitions</SheetTitle>
                    </SheetHeader>
                    <div className="mt-6 space-y-4">
                      <div>
                        <Label className="text-sm font-medium mb-2 block">Status</Label>
                        <div className="space-y-2">
                          <Button
                            variant={activeTab === 'all' ? 'default' : 'outline'}
                            className="w-full justify-between"
                            onClick={() => { setActiveTab('all'); setMobileFiltersOpen(false); }}
                            data-testid="button-filter-all"
                          >
                            <span>All</span>
                            {statusCounts.all > 0 && (
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-neutral-400 text-xs text-white">
                                {statusCounts.all}
                              </span>
                            )}
                          </Button>
                          {(user?.role === 'admin' || user?.role === 'contracts_manager') && (
                            <Button
                              variant={activeTab === 'pending' ? 'default' : 'outline'}
                              className="w-full justify-between"
                              onClick={() => { setActiveTab('pending'); setMobileFiltersOpen(false); }}
                              data-testid="button-filter-pending"
                            >
                              <span>Pending Approval</span>
                              {statusCounts.pending > 0 && (
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-yellow-600 text-xs text-white">
                                  {statusCounts.pending}
                                </span>
                              )}
                            </Button>
                          )}
                          {(user?.role === 'admin' || user?.role === 'finance') && (
                            <Button
                              variant={activeTab === 'ready_for_po' ? 'default' : 'outline'}
                              className="w-full justify-between"
                              onClick={() => { setActiveTab('ready_for_po'); setMobileFiltersOpen(false); }}
                              data-testid="button-filter-ready-for-po"
                            >
                              <span>Ready for PO</span>
                              {statusCounts.contracts_approved > 0 && (
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-xs text-white">
                                  {statusCounts.contracts_approved}
                                </span>
                              )}
                            </Button>
                          )}
                          <Button
                            variant={activeTab === 'approved' ? 'default' : 'outline'}
                            className="w-full justify-between"
                            onClick={() => { setActiveTab('approved'); setMobileFiltersOpen(false); }}
                            data-testid="button-filter-approved"
                          >
                            <span>Approved</span>
                            {statusCounts.approved > 0 && (
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-green-600 text-xs text-white">
                                {statusCounts.approved}
                              </span>
                            )}
                          </Button>
                          <Button
                            variant={activeTab === 'rejected' ? 'default' : 'outline'}
                            className="w-full justify-between"
                            onClick={() => { setActiveTab('rejected'); setMobileFiltersOpen(false); }}
                            data-testid="button-filter-rejected"
                          >
                            <span>Rejected</span>
                            {statusCounts.rejected > 0 && (
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs text-white">
                                {statusCounts.rejected}
                              </span>
                            )}
                          </Button>
                          <Button
                            variant={activeTab === 'cancelled' ? 'default' : 'outline'}
                            className="w-full justify-between"
                            onClick={() => { setActiveTab('cancelled'); setMobileFiltersOpen(false); }}
                            data-testid="button-filter-cancelled"
                          >
                            <span>Cancelled</span>
                            {statusCounts.cancelled > 0 && (
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-gray-600 text-xs text-white">
                                {statusCounts.cancelled}
                              </span>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </SheetContent>
                </Sheet>
                
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-textLight" />
                  <Input 
                    placeholder="Search..." 
                    className="pl-10"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    data-testid="input-search-mobile"
                  />
                </div>
              </div>
            </div>

            <TabsContent value={activeTab} className="mt-4">
              <div className="bg-white rounded-lg shadow overflow-hidden">
                {isLoading ? (
                  <>
                    {/* Desktop skeleton */}
                    <div className="hidden sm:block p-4">
                      <LoadingTableRows rowCount={8} columnCount={6} />
                    </div>
                    {/* Mobile skeleton */}
                    <div className="block sm:hidden p-4">
                      <LoadingCardGrid cardCount={4} />
                    </div>
                  </>
                ) : requisitions && requisitions.length > 0 ? (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden sm:block">
                      <ResponsiveTable>
                        <ResponsiveTableHeader>
                          <ResponsiveTableRow>
                            <ResponsiveTableHeaderCell essential>Requisition #</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell essential>Project</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell hideOnMobile>Supplier</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell hideOnMobile>Date</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell essential>Total</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell essential>Status</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell hideOnTablet>Performance</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell essential className="text-right min-w-[140px] action-column-fixed">Actions</ResponsiveTableHeaderCell>
                          </ResponsiveTableRow>
                        </ResponsiveTableHeader>
                        <ResponsiveTableBody>
                          {requisitions.map((req) => {
                            const { bg, text } = getStatusColor(req.status);
                            const performance = req.createdAt && req.deliveryDate ? calculateOrderPerformance(req.createdAt, req.deliveryDate) : null;
                            const borderClass = getStatusBorderClass(req.status);
                            return (
                              <ResponsiveTableRow key={req.id} className={borderClass}>
                                <ResponsiveTableCell essential className="font-medium font-mono text-truncate-responsive">{req.requisitionNumber}</ResponsiveTableCell>
                                <ResponsiveTableCell essential className="text-truncate-responsive">{projects.find(p => p.id === req.projectId)?.name || `Project ${req.projectId}`}</ResponsiveTableCell>
                                <ResponsiveTableCell hideOnMobile className="text-truncate-responsive">{suppliers.find(s => s.id === req.supplierId)?.name || `Supplier ${req.supplierId}`}</ResponsiveTableCell>
                                <ResponsiveTableCell hideOnMobile>{formatDate(req.requestDate)}</ResponsiveTableCell>
                                <ResponsiveTableCell essential className="font-medium">{formatCurrency(parseFloat(req.totalAmount.toString()))}</ResponsiveTableCell>
                                <ResponsiveTableCell essential>
                                  <StatusBadge status={req.status} variant="compact" />
                                </ResponsiveTableCell>
                                <ResponsiveTableCell hideOnTablet>
                                  {performance ? (
                                    <PerformanceBadge performance={performance} />
                                  ) : (
                                    <span className="text-xs text-gray-400">N/A</span>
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
                                            className="h-8 w-8 text-primary hover:text-primary-dark"
                                            onClick={() => handlePreviewRequisition(req.id)}
                                            data-testid={`button-preview-${req.id}`}
                                          >
                                            <Eye size={16} />
                                          </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>View Details</TooltipContent>
                                      </Tooltip>

                                      {/* Context-aware approval actions (visible for pending items) */}
                                      {req.status.toLowerCase() === "pending" && (user?.role === "contracts_manager" || user?.role === "admin") && (
                                        <>
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <Button 
                                                variant="ghost" 
                                                size="icon" 
                                                className="h-8 w-8 text-success hover:text-success/80"
                                                onClick={() => handleApproveRequisition(req.id)}
                                                data-testid={`button-approve-${req.id}`}
                                              >
                                                <CheckCircle size={16} />
                                              </Button>
                                            </TooltipTrigger>
                                            <TooltipContent>Approve Requisition</TooltipContent>
                                          </Tooltip>
                                        </>
                                      )}

                                      {/* Finance approval for contracts_approved items */}
                                      {req.status.toLowerCase() === "contracts_approved" && (user?.role === "finance" || user?.role === "admin") && (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button 
                                              variant="ghost" 
                                              size="icon" 
                                              className="h-8 w-8 text-success hover:text-success/80"
                                              onClick={() => handleApproveRequisition(req.id)}
                                              data-testid={`button-final-approve-${req.id}`}
                                            >
                                              <CheckCircle size={16} />
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent>Final Approval - Create PO</TooltipContent>
                                        </Tooltip>
                                      )}

                                      {/* Secondary Actions: Dropdown Menu */}
                                      <DropdownMenu>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <DropdownMenuTrigger asChild>
                                              <Button 
                                                variant="ghost" 
                                                size="icon" 
                                                className="h-8 w-8 text-primary hover:text-primary-dark"
                                                data-testid={`button-actions-${req.id}`}
                                              >
                                                <MoreVertical size={16} />
                                              </Button>
                                            </DropdownMenuTrigger>
                                          </TooltipTrigger>
                                          <TooltipContent>More Actions</TooltipContent>
                                        </Tooltip>
                                        <DropdownMenuContent align="end" className="w-48">
                                          {/* Edit action */}
                                          {(
                                            user?.role === "admin" || 
                                            (req.status.toLowerCase() === "pending" && (req.requestedById === user?.id || user?.role === "finance"))
                                          ) && (
                                            <DropdownMenuItem onClick={() => handleEditRequisition(req.id)}>
                                              <Edit size={14} className="mr-2" />
                                              Edit Requisition
                                            </DropdownMenuItem>
                                          )}

                                          {/* Email action */}
                                          {(req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin" || user?.role === "contracts_manager") && (
                                            <DropdownMenuItem onClick={() => {
                                              setSelectedRequisition(req.id);
                                              emailRequisitionMutation.mutate(req.id);
                                            }}>
                                              <Mail size={14} className="mr-2" />
                                              Email Requisition
                                            </DropdownMenuItem>
                                          )}

                                          {/* Separator before destructive actions */}
                                          {((req.status.toLowerCase() === "pending" && (req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin")) ||
                                            (req.status.toLowerCase() === "pending" && (user?.role === "contracts_manager" || user?.role === "admin")) ||
                                            (req.status.toLowerCase() === "contracts_approved" && (user?.role === "finance" || user?.role === "admin"))) && (
                                            <DropdownMenuSeparator />
                                          )}

                                          {/* Deny/Reject actions */}
                                          {req.status.toLowerCase() === "pending" && (user?.role === "contracts_manager" || user?.role === "admin") && (
                                            <DropdownMenuItem 
                                              className="text-destructive focus:text-destructive"
                                              onClick={() => {
                                                setRequisitionToApprove(req.id);
                                                setShowApprovalDialog(true);
                                              }}
                                              data-testid={`button-deny-${req.id}`}
                                            >
                                              <XCircle size={14} className="mr-2" />
                                              Deny Requisition
                                            </DropdownMenuItem>
                                          )}

                                          {req.status.toLowerCase() === "contracts_approved" && (user?.role === "finance" || user?.role === "admin") && (
                                            <DropdownMenuItem 
                                              className="text-destructive focus:text-destructive"
                                              onClick={() => {
                                                setRequisitionToApprove(req.id);
                                                setShowApprovalDialog(true);
                                              }}
                                              data-testid={`button-final-deny-${req.id}`}
                                            >
                                              <XCircle size={14} className="mr-2" />
                                              Deny Requisition
                                            </DropdownMenuItem>
                                          )}

                                          {/* Cancel action */}
                                          {req.status.toLowerCase() === "pending" && (
                                            req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin"
                                          ) && (
                                            <DropdownMenuItem 
                                              className="text-destructive focus:text-destructive"
                                              onClick={() => {
                                                setRequisitionToCancel(req);
                                                setShowCancelDialog(true);
                                              }}
                                            >
                                              <XCircle size={14} className="mr-2" />
                                              Cancel Requisition
                                            </DropdownMenuItem>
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
                      {requisitions.map((req) => {
                        const performance = req.createdAt && req.deliveryDate ? calculateOrderPerformance(req.createdAt, req.deliveryDate) : null;
                        const borderClass = getStatusBorderClass(req.status);
                        return (
                          <MobileCardItem key={req.id} onClick={() => handlePreviewRequisition(req.id)} className={borderClass}>
                            <div className="space-y-3">
                              <div className="flex justify-between items-start">
                                <div>
                                  <p className="text-responsive-sm font-medium font-mono">{req.requisitionNumber}</p>
                                  <p className="text-responsive-xs text-muted-foreground">
                                    {projects.find(p => p.id === req.projectId)?.name || `Project ${req.projectId}`}
                                  </p>
                                </div>
                                <StatusBadge status={req.status} variant="compact" />
                              </div>
                              
                              <div className="grid grid-cols-2 gap-3 text-responsive-xs">
                                <div>
                                  <p className="text-muted-foreground">Supplier</p>
                                  <p className="truncate">{suppliers.find(s => s.id === req.supplierId)?.name || 'Unknown'}</p>
                                </div>
                                <div>
                                  <p className="text-muted-foreground">Total</p>
                                  <p className="font-medium">{formatCurrency(parseFloat(req.totalAmount.toString()))}</p>
                                </div>
                                <div>
                                  <p className="text-muted-foreground">Date</p>
                                  <p>{formatDate(req.requestDate)}</p>
                                </div>
                                {performance && (
                                  <div>
                                    <p className="text-muted-foreground">Performance</p>
                                    <PerformanceBadge performance={performance} />
                                  </div>
                                )}
                              </div>

                              <div className="flex justify-end">
                                <ResponsiveTableActions>
                                  <Button 
                                    variant="ghost" 
                                    size="sm" 
                                    className="btn-action"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handlePreviewRequisition(req.id);
                                    }}
                                  >
                                    <Eye className="icon-responsive-sm" />
                                  </Button>
                                  {(
                                    user?.role === "admin" || 
                                    (req.status.toLowerCase() === "pending" && (req.requestedById === user?.id || user?.role === "finance" || user?.role === "contracts_manager"))
                                  ) && (
                                    <Button 
                                      variant="ghost" 
                                      size="sm" 
                                      className="btn-action"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleEditRequisition(req.id);
                                      }}
                                    >
                                      <Edit className="icon-responsive-sm" />
                                    </Button>
                                  )}
                                  {(req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin" || user?.role === "contracts_manager") && (
                                    <Button 
                                      variant="ghost" 
                                      size="sm" 
                                      className="btn-action"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedRequisition(req.id);
                                        emailRequisitionMutation.mutate(req.id);
                                      }}
                                    >
                                      <Mail className="icon-responsive-sm" />
                                    </Button>
                                  )}
                                  {/* Contracts manager and admin can approve/deny pending requisitions */}
                                  {req.status.toLowerCase() === "pending" && (user?.role === "contracts_manager" || user?.role === "admin") && (
                                    <>
                                      <Button 
                                        variant="ghost" 
                                        size="sm" 
                                        className="btn-action text-success hover:text-success/80"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleApproveRequisition(req.id);
                                        }}
                                        data-testid={`button-mobile-approve-${req.id}`}
                                        title="Approve requisition"
                                      >
                                        <CheckCircle className="icon-responsive-sm" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="btn-action text-destructive hover:text-destructive/80"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setRequisitionToApprove(req.id);
                                          setShowApprovalDialog(true);
                                        }}
                                        data-testid={`button-mobile-deny-${req.id}`}
                                        title="Deny requisition"
                                      >
                                        <XCircle className="icon-responsive-sm" />
                                      </Button>
                                    </>
                                  )}
                                  {/* Finance and admin can approve/deny contracts_approved requisitions (final approval + PO creation) */}
                                  {req.status.toLowerCase() === "contracts_approved" && (user?.role === "finance" || user?.role === "admin") && (
                                    <>
                                      <Button 
                                        variant="ghost" 
                                        size="sm" 
                                        className="btn-action text-success hover:text-success/80"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleApproveRequisition(req.id);
                                        }}
                                        data-testid={`button-mobile-final-approve-${req.id}`}
                                        title="Final approval - Create PO"
                                      >
                                        <CheckCircle className="icon-responsive-sm" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="btn-action text-destructive hover:text-destructive/80"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setRequisitionToApprove(req.id);
                                          setShowApprovalDialog(true);
                                        }}
                                        data-testid={`button-mobile-final-deny-${req.id}`}
                                        title="Deny requisition"
                                      >
                                        <XCircle className="icon-responsive-sm" />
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

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div className="flex items-center justify-between px-4 py-3 border-t mt-4">
                        <div className="text-sm text-neutral-textLight">
                          Showing {Math.min((currentPage - 1) * pageSize + 1, totalCount)} to {Math.min(currentPage * pageSize, totalCount)} of {totalCount} requisitions
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            data-testid="button-prev-page"
                          >
                            Previous
                          </Button>
                          <span className="text-sm text-neutral-textLight">
                            Page {currentPage} of {totalPages}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages}
                            data-testid="button-next-page"
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="p-8 text-center">
                    <h3 className="text-lg font-medium mb-2">No Requisitions Found</h3>
                    <p className="text-neutral-textLight mb-4">
                      {searchTerm || activeTab !== "all"
                        ? "Try adjusting your filters or search terms."
                        : "Get started by creating your first requisition."}
                    </p>
                    <Button onClick={handleShowForm}>
                      <Plus className="mr-2 h-4 w-4" />
                      New Requisition
                    </Button>
                  </div>
                )}

                {/* Results count when showing all on one page */}
                {totalCount > 0 && totalPages <= 1 && (
                  <div className="text-sm text-neutral-textLight px-4 py-3 border-t mt-4">
                    Showing all {totalCount} requisitions
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
          
          {/* Requisition Preview Dialog */}
          <Dialog open={isPreviewOpen} onOpenChange={handleClosePreview}>
            <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Requisition Preview</DialogTitle>
              </DialogHeader>
              {isLoadingDetails ? (
                <div className="p-8 text-center">
                  <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
                  <p className="mt-2 text-neutral-textLight">Loading details...</p>
                </div>
              ) : requisitionDetails ? (
                <RequisitionPreview 
                  requisition={requisitionDetails} 
                  onExportPdf={handleExportPdf}
                  onEmail={handleEmailRequisition}
                />
              ) : (
                <p className="text-neutral-textLight">Could not load requisition details.</p>
              )}
            </DialogContent>
          </Dialog>
          
          {/* Cancel Requisition Dialog */}
          <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Cancel Requisition</DialogTitle>
                <DialogDescription>
                  Are you sure you want to cancel this requisition? This action cannot be undone.
                </DialogDescription>
              </DialogHeader>
              
              {requisitionToCancel && (
                <div className="py-4">
                  <p className="text-sm font-semibold">Requisition Details:</p>
                  <div className="mt-2 space-y-1 text-sm">
                    <p>Requisition #: <span className="font-mono">{requisitionToCancel.requisitionNumber}</span></p>
                    <p>Project: {projects.find(p => p.id === requisitionToCancel.projectId)?.name || `Project ${requisitionToCancel.projectId}`}</p>
                    <p>Supplier: {suppliers.find(s => s.id === requisitionToCancel.supplierId)?.name || `Supplier ${requisitionToCancel.supplierId}`}</p>
                    <p>Total: {formatCurrency(parseFloat(requisitionToCancel.totalAmount.toString()))}</p>
                  </div>
                </div>
              )}
              
              <DialogFooter className="gap-2 sm:gap-0">
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setShowCancelDialog(false);
                    setRequisitionToCancel(null);
                  }}
                >
                  No, Keep it
                </Button>
                <Button 
                  variant="destructive" 
                  onClick={() => requisitionToCancel && cancelRequisitionMutation.mutate(requisitionToCancel.id)}
                  disabled={cancelRequisitionMutation.isPending}
                >
                  {cancelRequisitionMutation.isPending ? (
                    <span className="flex items-center">
                      <span className="animate-spin mr-2 h-4 w-4 border-2 border-b-transparent rounded-full"></span>
                      Cancelling...
                    </span>
                  ) : (
                    "Yes, Cancel Requisition"
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          
          {/* Approval Dialog */}
          <RequisitionApprovalDialog 
            isOpen={showApprovalDialog} 
            onClose={handleCloseApprovalDialog} 
            requisitionId={requisitionToApprove} 
          />

          {/* Requisition Edit Dialog */}
          <Dialog open={!!editingRequisition} onOpenChange={() => setEditingRequisition(null)}>
            <DialogContent className="max-w-5xl w-[95vw] max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Edit Requisition</DialogTitle>
              </DialogHeader>
              {editingRequisition && (
                <RequisitionViewEditLightweight 
                  requisitionId={editingRequisition} 
                  onClose={() => setEditingRequisition(null)} 
                  allowEdit={true}
                />
              )}
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
