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
import { WorksTypeBadge } from "@/components/ui/works-type-badge";
import { calculateOrderPerformance } from "@/lib/orderPerformance";
import { Plus, Search, Eye, Edit, Printer, FileText, Mail, XCircle, CheckCircle, ArrowLeft, MoreVertical, Filter } from "lucide-react";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

const statusTabLabels: Record<string, string> = {
  all: "All",
  pending: "Pending",
  awaiting_fc: "Awaiting FC",
  ready_for_po: "Awaiting Finance",
  approved: "Processed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="rounded-full p-0.5 hover:bg-foreground/10"
        aria-label={`Remove ${label} filter`}
      >
        <XCircle className="h-3 w-3" />
      </button>
    </span>
  );
}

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
  const [worksTypeFilter, setWorksTypeFilter] = useState<string>("all");
  const [editingRequisition, setEditingRequisition] = useState<number | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();

  // Active-filter awareness for the "clear filters" affordances + chips.
  const hasActiveFilters =
    Boolean(searchTerm) || activeTab !== "all" || Boolean(projectFilter) || worksTypeFilter !== "all";
  const clearAllFilters = () => {
    setSearchTerm("");
    setActiveTab("all");
    setProjectFilter(null);
    setWorksTypeFilter("all");
    setCurrentPage(1);
  };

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
      'awaiting_fc': 'contracts_approved',
      'ready_for_po': 'financial_controller_approved',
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
      financial_controller_approved: number;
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
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnMount: true,
    refetchOnReconnect: true,
  });

  // Smart auto-refresh with balanced performance (2 minutes)
  useAutoRefresh({
    queryKey: ['/api/requisitions', String(currentPage), activeTab, projectFilter ?? "", debouncedSearchTerm],
    interval: 2 * 60 * 1000 // 2 minutes - balanced updates with good performance
  });

  const tagWorksTypeMutation = useMutation({
    mutationFn: ({ id, worksType }: { id: number; worksType: string | null }) =>
      apiRequest('PATCH', `/api/requisitions/${id}/works-type`, { worksType }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      toast({ title: "Works type updated" });
    },
    onError: () => toast({ title: "Failed to update works type", variant: "destructive" }),
  });

  // Only admin/finance may classify works type; everyone else (incl. project_manager) sees a static badge.
  const canTagWorksType = user?.role === 'admin' || user?.role === 'finance';

  const allRequisitions = requisitionsData?.requisitions || [];
  const requisitions = worksTypeFilter === "all"
    ? allRequisitions
    : allRequisitions.filter((r: any) => r.worksType === worksTypeFilter);
  const totalCount = requisitionsData?.totalCount || 0;
  const statusCounts = requisitionsData?.statusCounts || {
    pending: 0,
    contracts_approved: 0,
    financial_controller_approved: 0,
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
        return 'border-l-4 border-l-amber-400';
      case 'contracts_approved':
        return 'border-l-4 border-l-blue-400';
      case 'financial_controller_approved':
        return 'border-l-4 border-l-indigo-400';
      case 'approved':
        return 'border-l-4 border-l-emerald-400';
      case 'rejected':
      case 'denied':
        return 'border-l-4 border-l-red-400';
      case 'cancelled':
        return 'border-l-4 border-l-slate-300';
      default:
        return '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Enhanced Page Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          {filteredProject && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLocation('/requisitions')}
              className="flex items-center text-muted-foreground hover:text-foreground -ml-2"
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back
            </Button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                {filteredProject ? `${filteredProject.name}` : 'Purchase Requisitions'}
              </h1>
              <span className="inline-flex items-center gap-1.5 text-xs text-green-600 font-normal">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                </span>
                Live
              </span>
            </div>
            {filteredProject ? (
              <p className="text-sm text-muted-foreground mt-0.5">
                {statusCounts.pending} outstanding requisition{statusCounts.pending !== 1 ? 's' : ''}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground mt-0.5 hidden sm:block">
                Manage and track all procurement requests
              </p>
            )}
          </div>
        </div>
        <Button 
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md hover:shadow-lg px-5 py-2.5 font-medium" 
          onClick={handleShowForm}
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New Requisition</span>
          <span className="sm:hidden">New</span>
        </Button>
      </div>
      
      {showForm ? (
        <RequisitionForm onSuccess={handleCloseForm} />
      ) : (
        <>
          {/* Tabs for filtering by status */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            {/* Desktop Filters - Refined Design */}
            <div className="hidden md:block bg-card rounded-xl shadow-sm border border-border p-5">
              <div className="flex justify-between items-center gap-6">
                <TabsList className="bg-muted/80 p-1 rounded-lg gap-1">
                  <TabsTrigger 
                    value="all" 
                    data-testid="tab-all"
                    className="data-[state=active]:bg-background data-[state=active]:shadow-sm px-4 py-2 rounded-md font-medium"
                  >
                    All
                    {statusCounts.all > 0 && (
                      <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground px-1.5">
                        {statusCounts.all}
                      </span>
                    )}
                  </TabsTrigger>
                  {(user?.role === 'admin' || user?.role === 'contracts_manager') && (
                    <TabsTrigger 
                      value="pending" 
                      data-testid="tab-pending"
                      className="data-[state=active]:bg-background data-[state=active]:shadow-sm px-4 py-2 rounded-md font-medium"
                    >
                      Pending
                      {statusCounts.pending > 0 && (
                        <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full badge-soft-warning text-xs font-semibold px-1.5">
                          {statusCounts.pending}
                        </span>
                      )}
                    </TabsTrigger>
                  )}
                  {(user?.role === 'admin' || user?.role === 'financial_controller') && (
                    <TabsTrigger
                      value="awaiting_fc"
                      data-testid="tab-awaiting-fc"
                      className="data-[state=active]:bg-background data-[state=active]:shadow-sm px-4 py-2 rounded-md font-medium"
                    >
                      Awaiting FC
                      {statusCounts.contracts_approved > 0 && (
                        <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full badge-soft-info text-xs font-semibold px-1.5">
                          {statusCounts.contracts_approved}
                        </span>
                      )}
                    </TabsTrigger>
                  )}
                  {(user?.role === 'admin' || user?.role === 'finance') && (
                    <TabsTrigger
                      value="ready_for_po"
                      data-testid="tab-ready-for-po"
                      className="data-[state=active]:bg-background data-[state=active]:shadow-sm px-4 py-2 rounded-md font-medium"
                    >
                      Awaiting Finance
                      {statusCounts.financial_controller_approved > 0 && (
                        <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full badge-soft-accent text-xs font-semibold px-1.5">
                          {statusCounts.financial_controller_approved}
                        </span>
                      )}
                    </TabsTrigger>
                  )}
                  <TabsTrigger 
                    value="approved" 
                    data-testid="tab-approved"
                    className="data-[state=active]:bg-background data-[state=active]:shadow-sm px-4 py-2 rounded-md font-medium"
                  >
                    Processed
                    {statusCounts.approved > 0 && (
                      <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full badge-soft-success text-xs font-semibold px-1.5">
                        {statusCounts.approved}
                      </span>
                    )}
                  </TabsTrigger>
                  <TabsTrigger 
                    value="rejected" 
                    data-testid="tab-rejected"
                    className="data-[state=active]:bg-background data-[state=active]:shadow-sm px-4 py-2 rounded-md font-medium"
                  >
                    Rejected
                    {statusCounts.rejected > 0 && (
                      <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full badge-soft-danger text-xs font-semibold px-1.5">
                        {statusCounts.rejected}
                      </span>
                    )}
                  </TabsTrigger>
                  <TabsTrigger 
                    value="cancelled" 
                    data-testid="tab-cancelled"
                    className="data-[state=active]:bg-background data-[state=active]:shadow-sm px-4 py-2 rounded-md font-medium"
                  >
                    Cancelled
                    {statusCounts.cancelled > 0 && (
                      <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground px-1.5">
                        {statusCounts.cancelled}
                      </span>
                    )}
                  </TabsTrigger>
                </TabsList>
                
                <div className="flex items-center gap-3">
                  <div className="relative w-72">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by REQ number, project..."
                      className="pl-10 bg-muted border-border focus:bg-background focus:border-primary rounded-lg"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      data-testid="input-search-requisitions"
                    />
                  </div>
                  <select
                    value={worksTypeFilter}
                    onChange={(e) => setWorksTypeFilter(e.target.value)}
                    className="h-10 rounded-lg border border-border bg-muted px-3 text-sm text-foreground focus:bg-background focus:border-primary focus:outline-none"
                  >
                    <option value="all">All Works Types</option>
                    <option value="normal_works">Normal Works</option>
                    <option value="ce">CE</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Mobile Filters - Button with Sheet */}
            <div className="md:hidden bg-card rounded-xl shadow-sm border border-border p-4">
              <div className="flex items-center justify-between gap-3">
                <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                  <SheetTrigger asChild>
                    <Button 
                      variant="outline" 
                      className="flex items-center gap-2 border-border bg-muted hover:bg-muted"
                      data-testid="button-mobile-filters"
                    >
                      <Filter className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">Filters</span>
                      {activeTab !== 'all' && (
                        <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white px-1.5">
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
                        <Label className="text-sm font-semibold text-foreground mb-3 block">Status</Label>
                        <div className="space-y-2">
                          <Button
                            variant={activeTab === 'all' ? 'default' : 'outline'}
                            className={`w-full justify-between h-12 ${activeTab === 'all' ? 'bg-blue-600 hover:bg-blue-700' : 'border-border hover:bg-muted'}`}
                            onClick={() => { setActiveTab('all'); setMobileFiltersOpen(false); }}
                            data-testid="button-filter-all"
                          >
                            <span className="font-medium">All</span>
                            {statusCounts.all > 0 && (
                              <span className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full text-xs font-semibold px-2 ${activeTab === 'all' ? 'bg-white/20 text-white' : 'bg-muted text-foreground'}`}>
                                {statusCounts.all}
                              </span>
                            )}
                          </Button>
                          {(user?.role === 'admin' || user?.role === 'contracts_manager') && (
                            <Button
                              variant={activeTab === 'pending' ? 'default' : 'outline'}
                              className={`w-full justify-between h-12 ${activeTab === 'pending' ? 'bg-blue-600 hover:bg-blue-700' : 'border-border hover:bg-muted'}`}
                              onClick={() => { setActiveTab('pending'); setMobileFiltersOpen(false); }}
                              data-testid="button-filter-pending"
                            >
                              <span className="font-medium">Pending</span>
                              {statusCounts.pending > 0 && (
                                <span className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full text-xs font-semibold px-2 ${activeTab === 'pending' ? 'bg-white/20 text-white' : 'badge-soft-warning'}`}>
                                  {statusCounts.pending}
                                </span>
                              )}
                            </Button>
                          )}
                          {(user?.role === 'admin' || user?.role === 'financial_controller') && (
                            <Button
                              variant={activeTab === 'awaiting_fc' ? 'default' : 'outline'}
                              className={`w-full justify-between h-12 ${activeTab === 'awaiting_fc' ? 'bg-blue-600 hover:bg-blue-700' : 'border-border hover:bg-muted'}`}
                              onClick={() => { setActiveTab('awaiting_fc'); setMobileFiltersOpen(false); }}
                              data-testid="button-filter-awaiting-fc"
                            >
                              <span className="font-medium">Awaiting FC</span>
                              {statusCounts.contracts_approved > 0 && (
                                <span className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full text-xs font-semibold px-2 ${activeTab === 'awaiting_fc' ? 'bg-white/20 text-white' : 'badge-soft-info'}`}>
                                  {statusCounts.contracts_approved}
                                </span>
                              )}
                            </Button>
                          )}
                          {(user?.role === 'admin' || user?.role === 'finance') && (
                            <Button
                              variant={activeTab === 'ready_for_po' ? 'default' : 'outline'}
                              className={`w-full justify-between h-12 ${activeTab === 'ready_for_po' ? 'bg-blue-600 hover:bg-blue-700' : 'border-border hover:bg-muted'}`}
                              onClick={() => { setActiveTab('ready_for_po'); setMobileFiltersOpen(false); }}
                              data-testid="button-filter-ready-for-po"
                            >
                              <span className="font-medium">Awaiting Finance</span>
                              {statusCounts.financial_controller_approved > 0 && (
                                <span className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full text-xs font-semibold px-2 ${activeTab === 'ready_for_po' ? 'bg-white/20 text-white' : 'badge-soft-accent'}`}>
                                  {statusCounts.financial_controller_approved}
                                </span>
                              )}
                            </Button>
                          )}
                          <Button
                            variant={activeTab === 'approved' ? 'default' : 'outline'}
                            className={`w-full justify-between h-12 ${activeTab === 'approved' ? 'bg-blue-600 hover:bg-blue-700' : 'border-border hover:bg-muted'}`}
                            onClick={() => { setActiveTab('approved'); setMobileFiltersOpen(false); }}
                            data-testid="button-filter-approved"
                          >
                            <span className="font-medium">Processed</span>
                            {statusCounts.approved > 0 && (
                              <span className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full text-xs font-semibold px-2 ${activeTab === 'approved' ? 'bg-white/20 text-white' : 'badge-soft-success'}`}>
                                {statusCounts.approved}
                              </span>
                            )}
                          </Button>
                          <Button
                            variant={activeTab === 'rejected' ? 'default' : 'outline'}
                            className={`w-full justify-between h-12 ${activeTab === 'rejected' ? 'bg-blue-600 hover:bg-blue-700' : 'border-border hover:bg-muted'}`}
                            onClick={() => { setActiveTab('rejected'); setMobileFiltersOpen(false); }}
                            data-testid="button-filter-rejected"
                          >
                            <span className="font-medium">Rejected</span>
                            {statusCounts.rejected > 0 && (
                              <span className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full text-xs font-semibold px-2 ${activeTab === 'rejected' ? 'bg-white/20 text-white' : 'badge-soft-danger'}`}>
                                {statusCounts.rejected}
                              </span>
                            )}
                          </Button>
                          <Button
                            variant={activeTab === 'cancelled' ? 'default' : 'outline'}
                            className={`w-full justify-between h-12 ${activeTab === 'cancelled' ? 'bg-blue-600 hover:bg-blue-700' : 'border-border hover:bg-muted'}`}
                            onClick={() => { setActiveTab('cancelled'); setMobileFiltersOpen(false); }}
                            data-testid="button-filter-cancelled"
                          >
                            <span className="font-medium">Cancelled</span>
                            {statusCounts.cancelled > 0 && (
                              <span className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full text-xs font-semibold px-2 ${activeTab === 'cancelled' ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground'}`}>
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
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Search REQ#..." 
                    className="pl-10 bg-muted border-border focus:bg-background focus:border-primary rounded-lg"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    data-testid="input-search-mobile"
                  />
                </div>
              </div>
            </div>

            <TabsContent value={activeTab} className="mt-5">
              {hasActiveFilters && (
                <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="active-filter-chips">
                  <span className="text-xs font-medium text-muted-foreground">Filters:</span>
                  {activeTab !== "all" && (
                    <FilterChip
                      label={statusTabLabels[activeTab] ?? activeTab}
                      onRemove={() => setActiveTab("all")}
                    />
                  )}
                  {searchTerm && (
                    <FilterChip label={`Search: "${searchTerm}"`} onRemove={() => setSearchTerm("")} />
                  )}
                  {projectFilter && (
                    <FilterChip
                      label={`Project: ${projects.find((p) => String(p.id) === projectFilter)?.name ?? projectFilter}`}
                      onRemove={() => setProjectFilter(null)}
                    />
                  )}
                  {worksTypeFilter !== "all" && (
                    <FilterChip
                      label={`Works: ${worksTypeFilter}`}
                      onRemove={() => setWorksTypeFilter("all")}
                    />
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearAllFilters}
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                    data-testid="button-clear-all-filters"
                  >
                    Clear all
                  </Button>
                </div>
              )}
              <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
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
                        <ResponsiveTableHeader className="bg-muted/80">
                          <ResponsiveTableRow>
                            <ResponsiveTableHeaderCell essential className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Requisition #</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell essential className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Project</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell hideOnMobile className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Supplier</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell hideOnMobile className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Works Type</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell hideOnMobile className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Date</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell essential className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Total</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell essential className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Status</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell hideOnTablet className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Performance</ResponsiveTableHeaderCell>
                            <ResponsiveTableHeaderCell essential className="text-right min-w-[140px] action-column-fixed text-muted-foreground font-semibold text-xs uppercase tracking-wide">Actions</ResponsiveTableHeaderCell>
                          </ResponsiveTableRow>
                        </ResponsiveTableHeader>
                        <ResponsiveTableBody>
                          {requisitions.map((req) => {
                            const { bg, text } = getStatusColor(req.status);
                            const performance = req.createdAt && req.deliveryDate ? calculateOrderPerformance(req.createdAt, req.deliveryDate) : null;
                            const borderClass = getStatusBorderClass(req.status);
                            return (
                              <ResponsiveTableRow key={req.id} className={`${borderClass} hover:bg-muted/50`}>
                                <ResponsiveTableCell essential className="font-semibold font-mono text-foreground text-truncate-responsive">{req.requisitionNumber}</ResponsiveTableCell>
                                <ResponsiveTableCell essential className="text-foreground text-truncate-responsive">{projects.find(p => p.id === req.projectId)?.name || `Project ${req.projectId}`}</ResponsiveTableCell>
                                <ResponsiveTableCell hideOnMobile className="text-muted-foreground text-truncate-responsive">{suppliers.find(s => s.id === req.supplierId)?.name || `Supplier ${req.supplierId}`}</ResponsiveTableCell>
                                <ResponsiveTableCell hideOnMobile onClick={(e: React.MouseEvent) => e.stopPropagation()}>
                                  {canTagWorksType ? (
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <button className="cursor-pointer hover:opacity-80 transition-opacity">
                                          <WorksTypeBadge worksType={(req as any).worksType} />
                                        </button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="start">
                                        <DropdownMenuItem onClick={() => tagWorksTypeMutation.mutate({ id: req.id, worksType: 'normal_works' })}>Normal Works</DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => tagWorksTypeMutation.mutate({ id: req.id, worksType: 'ce' })}>CE</DropdownMenuItem>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onClick={() => tagWorksTypeMutation.mutate({ id: req.id, worksType: null })}>Clear</DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  ) : (
                                    <WorksTypeBadge worksType={(req as any).worksType} />
                                  )}
                                </ResponsiveTableCell>
                                <ResponsiveTableCell hideOnMobile className="text-muted-foreground">{formatDate(req.requestDate)}</ResponsiveTableCell>
                                <ResponsiveTableCell essential className="font-semibold text-foreground">{formatCurrency(parseFloat(req.totalAmount.toString()))}</ResponsiveTableCell>
                                <ResponsiveTableCell essential>
                                  <StatusBadge status={req.status} variant="compact" />
                                </ResponsiveTableCell>
                                <ResponsiveTableCell hideOnTablet>
                                  {performance ? (
                                    <PerformanceBadge performance={performance} />
                                  ) : (
                                    <span className="text-xs text-muted-foreground italic">-</span>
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
                                            className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg"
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
                                                className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg"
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

                                      {/* Financial Controller review for contracts_approved items */}
                                      {req.status.toLowerCase() === "contracts_approved" && user?.role === "financial_controller" && (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-8 w-8 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg"
                                              onClick={() => handleApproveRequisition(req.id)}
                                              data-testid={`button-fc-approve-${req.id}`}
                                            >
                                              <CheckCircle size={16} />
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent>Financial Controller Approval</TooltipContent>
                                        </Tooltip>
                                      )}

                                      {/* Finance approval for financial_controller_approved items */}
                                      {req.status.toLowerCase() === "financial_controller_approved" && (user?.role === "finance" || user?.role === "admin") && (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg"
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
                                                className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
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
                                            (req.status.toLowerCase() === "contracts_approved" && user?.role === "financial_controller") ||
                                            (req.status.toLowerCase() === "financial_controller_approved" && (user?.role === "finance" || user?.role === "admin"))) && (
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

                                          {req.status.toLowerCase() === "contracts_approved" && user?.role === "financial_controller" && (
                                            <DropdownMenuItem
                                              className="text-destructive focus:text-destructive"
                                              onClick={() => {
                                                setRequisitionToApprove(req.id);
                                                setShowApprovalDialog(true);
                                              }}
                                              data-testid={`button-fc-deny-${req.id}`}
                                            >
                                              <XCircle size={14} className="mr-2" />
                                              Deny Requisition
                                            </DropdownMenuItem>
                                          )}

                                          {req.status.toLowerCase() === "financial_controller_approved" && (user?.role === "finance" || user?.role === "admin") && (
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
                        const needsContractsApproval = req.status.toLowerCase() === "pending" && (user?.role === "contracts_manager" || user?.role === "admin");
                        const needsFcApproval = req.status.toLowerCase() === "contracts_approved" && user?.role === "financial_controller";
                        const needsFinanceApproval = req.status.toLowerCase() === "financial_controller_approved" && (user?.role === "finance" || user?.role === "admin");
                        const needsAction = needsContractsApproval || needsFcApproval || needsFinanceApproval;
                        const actionCardClass = needsContractsApproval
                          ? "ring-2 ring-amber-400 border-amber-300 bg-amber-50/30"
                          : needsFcApproval
                            ? "ring-2 ring-indigo-400 border-indigo-300 bg-indigo-50/30"
                            : needsFinanceApproval
                            ? "ring-2 ring-blue-400 border-blue-300 bg-blue-50/30"
                            : "bg-card border-border";
                        return (
                          <MobileCardItem key={req.id} onClick={() => handlePreviewRequisition(req.id)} className={`${borderClass} ${actionCardClass} rounded-xl shadow-sm border`}>
                            <div className="space-y-3">
                              {/* Action needed banner for cards requiring approval */}
                              {needsAction && (
                                <div className={`-mx-4 -mt-4 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 rounded-t-xl ${needsContractsApproval ? 'bg-amber-500 text-white' : needsFcApproval ? 'bg-indigo-500 text-white' : 'bg-blue-500 text-white'}`}>
                                  <CheckCircle className="h-3.5 w-3.5" />
                                  {needsContractsApproval ? 'Awaiting Your Approval' : needsFcApproval ? 'Awaiting Your Review' : 'Ready for Final Approval'}
                                </div>
                              )}
                              <div className="flex justify-between items-start">
                                <div>
                                  <p className="text-sm font-semibold font-mono text-foreground">{req.requisitionNumber}</p>
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    {projects.find(p => p.id === req.projectId)?.name || `Project ${req.projectId}`}
                                  </p>
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                  <StatusBadge status={req.status} variant="compact" />
                                  <div onClick={(e) => e.stopPropagation()}>
                                    {canTagWorksType ? (
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <button className="cursor-pointer hover:opacity-80 transition-opacity">
                                            <WorksTypeBadge worksType={(req as any).worksType} />
                                          </button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                          <DropdownMenuItem onClick={() => tagWorksTypeMutation.mutate({ id: req.id, worksType: 'normal_works' })}>Normal Works</DropdownMenuItem>
                                          <DropdownMenuItem onClick={() => tagWorksTypeMutation.mutate({ id: req.id, worksType: 'ce' })}>CE</DropdownMenuItem>
                                          <DropdownMenuSeparator />
                                          <DropdownMenuItem onClick={() => tagWorksTypeMutation.mutate({ id: req.id, worksType: null })}>Clear</DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                    ) : (
                                      <WorksTypeBadge worksType={(req as any).worksType} />
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-3 text-xs">
                                <div>
                                  <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Supplier</p>
                                  <p className="truncate text-foreground mt-0.5">{suppliers.find(s => s.id === req.supplierId)?.name || 'Unknown'}</p>
                                </div>
                                <div>
                                  <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Total</p>
                                  <p className="font-semibold text-foreground mt-0.5">{formatCurrency(parseFloat(req.totalAmount.toString()))}</p>
                                </div>
                                <div>
                                  <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Date</p>
                                  <p className="text-muted-foreground mt-0.5">{formatDate(req.requestDate)}</p>
                                </div>
                                {performance && (
                                  <div>
                                    <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Performance</p>
                                    <div className="mt-0.5"><PerformanceBadge performance={performance} /></div>
                                  </div>
                                )}
                              </div>

                              {/* Quick actions row - hide when approval buttons are shown to avoid clutter */}
                              {!needsAction && (
                                <div className="flex justify-end gap-2 pt-2 border-t border-border">
                                  <Button 
                                    variant="outline" 
                                    size="sm" 
                                    className="h-10 px-3 text-blue-600 border-blue-200 hover:bg-blue-50 rounded-lg font-medium"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handlePreviewRequisition(req.id);
                                    }}
                                  >
                                    <Eye className="h-4 w-4 mr-1.5" />
                                    View
                                  </Button>
                                  {(
                                    user?.role === "admin" || 
                                    (req.status.toLowerCase() === "pending" && (req.requestedById === user?.id || user?.role === "finance" || user?.role === "contracts_manager"))
                                  ) && (
                                    <Button 
                                      variant="outline" 
                                      size="sm" 
                                      className="h-10 px-3 text-muted-foreground border-border hover:bg-muted rounded-lg font-medium"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleEditRequisition(req.id);
                                      }}
                                    >
                                      <Edit className="h-4 w-4 mr-1.5" />
                                      Edit
                                    </Button>
                                  )}
                                  {(req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin" || user?.role === "contracts_manager") && (
                                    <Button 
                                      variant="outline" 
                                      size="sm" 
                                      className="h-10 px-3 text-muted-foreground border-border hover:bg-muted rounded-lg font-medium"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedRequisition(req.id);
                                        emailRequisitionMutation.mutate(req.id);
                                      }}
                                    >
                                      <Mail className="h-4 w-4 mr-1.5" />
                                      Email
                                    </Button>
                                  )}
                                </div>
                              )}
                              
                              {/* Prominent approval actions for pending requisitions - Contracts Manager / Admin */}
                              {req.status.toLowerCase() === "pending" && (user?.role === "contracts_manager" || user?.role === "admin") && (
                                <div className="flex gap-3 pt-3 border-t border-amber-200 mt-2">
                                  <Button 
                                    variant="default"
                                    className="flex-1 h-14 bg-emerald-600 hover:bg-emerald-700 text-white text-base font-semibold rounded-xl shadow-md active:scale-95 transition-transform"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleApproveRequisition(req.id);
                                    }}
                                    data-testid={`button-mobile-approve-${req.id}`}
                                  >
                                    <CheckCircle className="h-5 w-5 mr-2" />
                                    Approve
                                  </Button>
                                  <Button
                                    variant="outline"
                                    className="flex-1 h-14 border-2 border-red-300 text-red-600 hover:bg-red-50 hover:border-red-400 text-base font-semibold rounded-xl active:scale-95 transition-transform"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRequisitionToApprove(req.id);
                                      setShowApprovalDialog(true);
                                    }}
                                    data-testid={`button-mobile-deny-${req.id}`}
                                  >
                                    <XCircle className="h-5 w-5 mr-2" />
                                    Deny
                                  </Button>
                                </div>
                              )}
                              
                              {/* Prominent review actions for contracts_approved requisitions - Financial Controller (note + send to finance) */}
                              {req.status.toLowerCase() === "contracts_approved" && user?.role === "financial_controller" && (
                                <div className="flex gap-3 pt-3 border-t border-indigo-200 mt-2">
                                  <Button
                                    variant="default"
                                    className="flex-1 h-14 bg-indigo-600 hover:bg-indigo-700 text-white text-base font-semibold rounded-xl shadow-md active:scale-95 transition-transform"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleApproveRequisition(req.id);
                                    }}
                                    data-testid={`button-mobile-fc-approve-${req.id}`}
                                  >
                                    <CheckCircle className="h-5 w-5 mr-2" />
                                    Approve & Add Note
                                  </Button>
                                  <Button
                                    variant="outline"
                                    className="flex-1 h-14 border-2 border-red-300 text-red-600 hover:bg-red-50 hover:border-red-400 text-base font-semibold rounded-xl active:scale-95 transition-transform"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRequisitionToApprove(req.id);
                                      setShowApprovalDialog(true);
                                    }}
                                    data-testid={`button-mobile-fc-deny-${req.id}`}
                                  >
                                    <XCircle className="h-5 w-5 mr-2" />
                                    Deny
                                  </Button>
                                </div>
                              )}

                              {/* Prominent approval actions for financial_controller_approved requisitions - Finance / Admin (Final approval + PO) */}
                              {req.status.toLowerCase() === "financial_controller_approved" && (user?.role === "finance" || user?.role === "admin") && (
                                <div className="flex gap-3 pt-3 border-t border-blue-200 mt-2">
                                  <Button
                                    variant="default"
                                    className="flex-1 h-14 bg-emerald-600 hover:bg-emerald-700 text-white text-base font-semibold rounded-xl shadow-md active:scale-95 transition-transform"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleApproveRequisition(req.id);
                                    }}
                                    data-testid={`button-mobile-final-approve-${req.id}`}
                                  >
                                    <CheckCircle className="h-5 w-5 mr-2" />
                                    Approve & Create PO
                                  </Button>
                                  <Button
                                    variant="outline"
                                    className="flex-1 h-14 border-2 border-red-300 text-red-600 hover:bg-red-50 hover:border-red-400 text-base font-semibold rounded-xl active:scale-95 transition-transform"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRequisitionToApprove(req.id);
                                      setShowApprovalDialog(true);
                                    }}
                                    data-testid={`button-mobile-final-deny-${req.id}`}
                                  >
                                    <XCircle className="h-5 w-5 mr-2" />
                                    Deny
                                  </Button>
                                </div>
                              )}
                            </div>
                          </MobileCardItem>
                        );
                      })}
                    </MobileCardList>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div className="flex items-center justify-between px-5 py-4 border-t border-border bg-muted/50">
                        <div className="text-sm text-muted-foreground">
                          Showing <span className="font-medium text-foreground">{Math.min((currentPage - 1) * pageSize + 1, totalCount)}</span> to <span className="font-medium text-foreground">{Math.min(currentPage * pageSize, totalCount)}</span> of <span className="font-medium text-foreground">{totalCount}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            data-testid="button-prev-page"
                            className="border-border hover:bg-muted"
                          >
                            Previous
                          </Button>
                          <span className="text-sm text-muted-foreground px-2">
                            Page <span className="font-medium">{currentPage}</span> of <span className="font-medium">{totalPages}</span>
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages}
                            data-testid="button-next-page"
                            className="border-border hover:bg-muted"
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <EmptyState
                    icon={FileText}
                    title="No requisitions found"
                    description={
                      hasActiveFilters
                        ? "Try adjusting your filters or search terms."
                        : "Get started by creating your first requisition."
                    }
                    action={{ label: "New Requisition", onClick: handleShowForm, icon: Plus }}
                    secondaryAction={
                      hasActiveFilters
                        ? { label: "Clear filters", onClick: clearAllFilters, icon: XCircle }
                        : undefined
                    }
                  />
                )}

                {/* Results count when showing all on one page */}
                {totalCount > 0 && totalPages <= 1 && (
                  <div className="text-sm text-muted-foreground px-5 py-3 border-t border-border bg-muted/50">
                    Showing all <span className="font-medium text-foreground">{totalCount}</span> requisitions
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
                  <p className="mt-2 text-muted-foreground">Loading details...</p>
                </div>
              ) : requisitionDetails ? (
                <RequisitionPreview 
                  requisition={requisitionDetails} 
                  onExportPdf={handleExportPdf}
                  onEmail={handleEmailRequisition}
                />
              ) : (
                <p className="text-muted-foreground">Could not load requisition details.</p>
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
