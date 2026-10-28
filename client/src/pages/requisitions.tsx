import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import { Requisition, Project, Supplier } from "@shared/schema";
import { can, Capability } from "@shared/permissions";
import RequisitionForm from "@/components/requisitions/RequisitionForm";
import RequisitionPreview from "@/components/requisitions/RequisitionPreview";
import RequisitionApprovalDialog from "@/components/requisitions/RequisitionApprovalDialog";
import RequisitionViewEditLightweight from "@/components/requisitions/RequisitionViewEditLightweight";
import { RequisitionDesktopActions, RequisitionMobileActions, WorksTypeTag, getStageHighlight } from "@/components/requisitions/RequisitionRowActions";
import { getApiErrorMessage, getRequisitionActions, triggerBlobDownload } from "@/components/requisitions/requisitionHelpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, ResponsiveTableActions, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatCurrency, formatDate } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { PerformanceBadge } from "@/components/ui/performance-badge";
import { calculateOrderPerformance } from "@/lib/orderPerformance";
import { Plus, Search, FileText, XCircle, CheckCircle, ArrowLeft, Filter } from "lucide-react";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

type StatusCounts = {
  pending: number;
  contracts_approved: number;
  financial_controller_approved: number;
  approved: number;
  processed?: number;
  rejected: number;
  cancelled: number;
  all: number;
};

type StatusTab = {
  value: string;
  label: string;
  status?: string;
  count: (c: StatusCounts) => number;
  activeBadge: string;
  capability?: Capability;
};

const STATUS_TABS: StatusTab[] = [
  { value: "all", label: "All", count: (c) => c.all, activeBadge: "bg-muted text-foreground" },
  { value: "pending", label: "Pending", status: "pending", count: (c) => c.pending, activeBadge: "bg-amber-100 text-amber-700", capability: "approveContracts" },
  { value: "awaiting_fc", label: "Awaiting FC", status: "contracts_approved", count: (c) => c.contracts_approved, activeBadge: "bg-blue-100 text-blue-700", capability: "approveFinancialController" },
  { value: "ready_for_po", label: "Awaiting Finance", status: "financial_controller_approved", count: (c) => c.financial_controller_approved, activeBadge: "bg-indigo-100 text-indigo-700", capability: "approveFinal" },
  { value: "processed", label: "Processed", status: "processed", count: (c) => c.processed ?? c.approved, activeBadge: "bg-emerald-100 text-emerald-700" },
  { value: "rejected", label: "Rejected", status: "rejected", count: (c) => c.rejected, activeBadge: "bg-red-100 text-red-700" },
  { value: "cancelled", label: "Cancelled", status: "cancelled", count: (c) => c.cancelled, activeBadge: "bg-muted text-muted-foreground" },
];

const EMPTY_COUNTS: StatusCounts = {
  pending: 0,
  contracts_approved: 0,
  financial_controller_approved: 0,
  approved: 0,
  rejected: 0,
  cancelled: 0,
  all: 0,
};

const WORKS_TYPE_LABELS: Record<string, string> = { normal_works: "Normal Works", ce: "CE" };

// Color-coded left border for quick visual scanning
function getStatusBorderClass(status: string) {
  switch (status.toLowerCase()) {
    case "pending":
      return "border-l-4 border-l-amber-400";
    case "contracts_approved":
      return "border-l-4 border-l-blue-400";
    case "financial_controller_approved":
      return "border-l-4 border-l-indigo-400";
    case "approved":
    case "processed":
      return "border-l-4 border-l-emerald-400";
    case "rejected":
    case "denied":
      return "border-l-4 border-l-red-400";
    case "cancelled":
      return "border-l-4 border-l-slate-300";
    default:
      return "";
  }
}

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
  const [, setLocation] = useLocation();
  const search = useSearch();
  const [showForm, setShowForm] = useState(false);
  const [activeTab, setActiveTab] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  const [selectedRequisition, setSelectedRequisition] = useState<number | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [requisitionToCancel, setRequisitionToCancel] = useState<Requisition | null>(null);
  const [approvalTarget, setApprovalTarget] = useState<{ id: number; reject: boolean } | null>(null);
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [worksTypeFilter, setWorksTypeFilter] = useState<string>("all");
  const [editingRequisition, setEditingRequisition] = useState<number | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();

  const visibleTabs = STATUS_TABS.filter((t) => !t.capability || can(user?.role, t.capability));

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

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, projectFilter, worksTypeFilter]);

  // Check URL params
  useEffect(() => {
    const searchParams = new URLSearchParams(search);

    if (searchParams.get('new') === 'true') {
      setShowForm(true);
      setLocation('/requisitions', { replace: true });
    }

    const status = searchParams.get('status');
    if (status) {
      const tab = status === 'approved' ? 'processed' : status;
      if (STATUS_TABS.some((t) => t.value === tab)) {
        setActiveTab(tab);
      }
    }

    setProjectFilter(searchParams.get('projectId'));
  }, [search, setLocation]);

  // Build query parameters for pagination
  const queryParams = new URLSearchParams();
  queryParams.set('page', currentPage.toString());
  queryParams.set('pageSize', pageSize.toString());
  const tabStatus = STATUS_TABS.find((t) => t.value === activeTab)?.status;
  if (tabStatus) queryParams.set('status', tabStatus);
  if (projectFilter) queryParams.set('projectId', projectFilter);
  if (debouncedSearchTerm) queryParams.set('search', debouncedSearchTerm);
  if (worksTypeFilter !== 'all') queryParams.set('worksType', worksTypeFilter);

  // Paginated requisitions with server-side filtering
  const { data: requisitionsData, isLoading } = useQuery<{
    requisitions: Requisition[];
    totalCount: number;
    statusCounts: StatusCounts;
  }>({
    queryKey: ['/api/requisitions', currentPage, activeTab, projectFilter, debouncedSearchTerm, worksTypeFilter],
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

  const tagWorksTypeMutation = useMutation({
    mutationFn: ({ id, worksType }: { id: number; worksType: string | null }) =>
      apiRequest('PATCH', `/api/requisitions/${id}/works-type`, { worksType }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      toast({ title: "Works type updated" });
    },
    onError: (error: Error) =>
      toast({ title: "Failed to update works type", description: getApiErrorMessage(error, ""), variant: "destructive" }),
  });

  const requisitions = requisitionsData?.requisitions || [];
  const totalCount = requisitionsData?.totalCount || 0;
  const statusCounts = requisitionsData?.statusCounts || EMPTY_COUNTS;
  const totalPages = Math.ceil(totalCount / pageSize);

  // Long-term caching for static data that rarely changes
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
        description: getApiErrorMessage(error, "The requisition could not be cancelled."),
        variant: "destructive",
      });
    }
  });

  const { data: requisitionDetails, isLoading: isLoadingDetails } = useQuery<any>({
    queryKey: ['/api/requisitions', selectedRequisition, 'with-items'],
    queryFn: async () => {
      const [requisitionResponse, itemsResponse] = await Promise.all([
        apiRequest('GET', `/api/requisitions/${selectedRequisition}`),
        apiRequest('GET', `/api/requisitions/${selectedRequisition}/items`)
      ]);
      const requisitionData = await requisitionResponse.json();
      const itemsData = await itemsResponse.json();
      return { ...requisitionData, items: itemsData };
    },
    enabled: selectedRequisition !== null
  });

  const handleShowForm = () => setShowForm(true);
  const handleCloseForm = () => setShowForm(false);

  const handlePreviewRequisition = (id: number) => {
    setSelectedRequisition(id);
    setIsPreviewOpen(true);
  };

  const handleClosePreview = () => {
    setIsPreviewOpen(false);
    setSelectedRequisition(null);
  };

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
        description: getApiErrorMessage(error, "There was an error queuing the email. Please try again."),
        variant: "destructive"
      });
    }
  });
  const emailPendingId = emailRequisitionMutation.isPending ? emailRequisitionMutation.variables ?? null : null;

  const handleExportPdf = async () => {
    if (!selectedRequisition) return;
    try {
      const response = await apiRequest('GET', `/api/requisitions/${selectedRequisition}/pdf`);
      triggerBlobDownload(await response.blob(), `requisition-${selectedRequisition}.pdf`);
      toast({
        title: "PDF exported",
        description: "The requisition PDF has been downloaded.",
      });
    } catch (error) {
      toast({
        title: "PDF Generation Failed",
        description: getApiErrorMessage(error, "Unknown error occurred"),
        variant: "destructive"
      });
    }
  };

  const handleEmailRequisition = () => {
    if (selectedRequisition && !emailRequisitionMutation.isPending) {
      emailRequisitionMutation.mutate(selectedRequisition);
    }
  };

  const rowHandlers = {
    onView: handlePreviewRequisition,
    onApprove: (id: number) => setApprovalTarget({ id, reject: false }),
    onReject: (id: number) => setApprovalTarget({ id, reject: true }),
    onEdit: (id: number) => setEditingRequisition(id),
    onEmail: (id: number) => {
      if (!emailRequisitionMutation.isPending) emailRequisitionMutation.mutate(id);
    },
    onCancel: (req: Requisition) => {
      setRequisitionToCancel(req);
      setShowCancelDialog(true);
    },
    emailPendingId,
  };
  const handleTagWorksType = (id: number, worksType: string | null) => tagWorksTypeMutation.mutate({ id, worksType });

  const filteredProject = projectFilter ? projects.find(p => p.id === parseInt(projectFilter)) : null;
  const projectName = (id: number | null) => projects.find(p => p.id === id)?.name || `Project ${id}`;
  const supplierName = (id: number | null, fallback: string) => suppliers.find(s => s.id === id)?.name || fallback;

  const countBadge = (tab: StatusTab, className: string) => {
    const count = tab.count(statusCounts);
    return count > 0 ? <span className={className}>{count}</span> : null;
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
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
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2">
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
          className="shrink-0 flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md hover:shadow-lg px-5 py-2.5 font-medium"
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
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            {/* Desktop Filters */}
            <div className="hidden md:block bg-card rounded-xl shadow-sm border border-border p-5">
              <div className="flex flex-wrap justify-between items-center gap-x-6 gap-y-3">
                <TabsList className="bg-muted/80 p-1 rounded-lg gap-1 h-auto flex-wrap">
                  {visibleTabs.map((tab) => (
                    <TabsTrigger
                      key={tab.value}
                      value={tab.value}
                      data-testid={`tab-${tab.value.replace(/_/g, '-')}`}
                      className="data-[state=active]:bg-card data-[state=active]:shadow-sm px-4 py-2 rounded-md font-medium"
                    >
                      {tab.label}
                      {countBadge(tab, `ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full text-xs font-semibold px-1.5 ${tab.activeBadge}`)}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <div className="flex items-center gap-3">
                  <div className="relative w-72">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search REQ number, project, supplier or requester..."
                      aria-label="Search requisitions"
                      className="pl-10 bg-muted border-border focus:bg-card focus:border-blue-300 rounded-lg"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      data-testid="input-search-requisitions"
                    />
                  </div>
                  <select
                    aria-label="Filter by works type"
                    value={worksTypeFilter}
                    onChange={(e) => setWorksTypeFilter(e.target.value)}
                    className="h-10 rounded-lg border border-border bg-muted px-3 text-sm text-foreground focus:bg-card focus:border-blue-300 focus:outline-none"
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
                      {(activeTab !== 'all' || worksTypeFilter !== 'all') && (
                        <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white px-1.5">
                          {(activeTab !== 'all' ? 1 : 0) + (worksTypeFilter !== 'all' ? 1 : 0)}
                        </span>
                      )}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="bottom" className="h-[80vh] overflow-y-auto">
                    <SheetHeader>
                      <SheetTitle>Filter Requisitions</SheetTitle>
                    </SheetHeader>
                    <div className="mt-6 space-y-6">
                      <div>
                        <Label className="text-sm font-semibold text-foreground mb-3 block">Status</Label>
                        <div className="space-y-2">
                          {visibleTabs.map((tab) => {
                            const active = activeTab === tab.value;
                            return (
                              <Button
                                key={tab.value}
                                variant={active ? 'default' : 'outline'}
                                className={`w-full justify-between h-12 ${active ? 'bg-blue-600 hover:bg-blue-700' : 'border-border hover:bg-muted'}`}
                                onClick={() => { setActiveTab(tab.value); setMobileFiltersOpen(false); }}
                                data-testid={`button-filter-${tab.value.replace(/_/g, '-')}`}
                              >
                                <span className="font-medium">{tab.label}</span>
                                {countBadge(tab, `inline-flex h-6 min-w-[24px] items-center justify-center rounded-full text-xs font-semibold px-2 ${active ? 'bg-white/20 text-white' : tab.activeBadge}`)}
                              </Button>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="mobile-works-type" className="text-sm font-semibold text-foreground mb-3 block">Works Type</Label>
                        <select
                          id="mobile-works-type"
                          value={worksTypeFilter}
                          onChange={(e) => setWorksTypeFilter(e.target.value)}
                          className="h-12 w-full rounded-lg border border-border bg-muted px-3 text-sm text-foreground focus:bg-card focus:border-blue-300 focus:outline-none"
                        >
                          <option value="all">All Works Types</option>
                          <option value="normal_works">Normal Works</option>
                          <option value="ce">CE</option>
                        </select>
                      </div>
                    </div>
                  </SheetContent>
                </Sheet>

                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search REQ#..."
                    aria-label="Search requisitions"
                    className="pl-10 bg-muted border-border focus:bg-card focus:border-blue-300 rounded-lg"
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
                      label={STATUS_TABS.find((t) => t.value === activeTab)?.label ?? activeTab}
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
                      label={`Works: ${WORKS_TYPE_LABELS[worksTypeFilter] ?? worksTypeFilter}`}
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
                    <div className="hidden sm:block p-4">
                      <LoadingTableRows rowCount={8} columnCount={6} />
                    </div>
                    <div className="block sm:hidden p-4">
                      <LoadingCardGrid cardCount={4} />
                    </div>
                  </>
                ) : requisitions.length > 0 ? (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden sm:block">
                      <ResponsiveTable className="[&_th]:md:!px-3 [&_td]:md:!px-3">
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
                            const performance = req.createdAt && req.deliveryDate ? calculateOrderPerformance(req.createdAt, req.deliveryDate) : null;
                            const actions = getRequisitionActions(req, user);
                            return (
                              <ResponsiveTableRow key={req.id} className={`${getStatusBorderClass(req.status)} hover:bg-muted/50`}>
                                <ResponsiveTableCell essential className="font-semibold font-mono text-foreground text-truncate-responsive">{req.requisitionNumber}</ResponsiveTableCell>
                                <ResponsiveTableCell essential className="text-foreground text-truncate-responsive min-w-[160px] max-w-[240px]">{projectName(req.projectId)}</ResponsiveTableCell>
                                <ResponsiveTableCell hideOnMobile className="text-muted-foreground text-truncate-responsive min-w-[140px] max-w-[220px]">{supplierName(req.supplierId, `Supplier ${req.supplierId}`)}</ResponsiveTableCell>
                                <ResponsiveTableCell hideOnMobile>
                                  <WorksTypeTag requisitionId={req.id} worksType={req.worksType} label={req.requisitionNumber} canTag={actions.canTagWorksType} onTag={handleTagWorksType} />
                                </ResponsiveTableCell>
                                <ResponsiveTableCell hideOnMobile className="text-muted-foreground whitespace-nowrap">{formatDate(req.requestDate)}</ResponsiveTableCell>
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
                                    <RequisitionDesktopActions req={req} actions={actions} {...rowHandlers} />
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
                        const actions = getRequisitionActions(req, user);
                        const highlight = getStageHighlight(actions.approvalStage);
                        return (
                          <MobileCardItem
                            key={req.id}
                            onClick={() => handlePreviewRequisition(req.id)}
                            className={`${getStatusBorderClass(req.status)} ${highlight?.card ?? "bg-card border-border"} rounded-xl shadow-sm border`}
                          >
                            <div className="space-y-3">
                              {highlight && (
                                <div className={`-mx-4 -mt-4 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 rounded-t-xl ${highlight.bannerClass}`}>
                                  <CheckCircle className="h-3.5 w-3.5" />
                                  {highlight.banner}
                                </div>
                              )}
                              <div className="flex justify-between items-start">
                                <div>
                                  <p className="text-sm font-semibold font-mono text-foreground">{req.requisitionNumber}</p>
                                  <p className="text-xs text-muted-foreground mt-0.5">{projectName(req.projectId)}</p>
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                  <StatusBadge status={req.status} variant="compact" />
                                  <WorksTypeTag requisitionId={req.id} worksType={req.worksType} label={req.requisitionNumber} canTag={actions.canTagWorksType} onTag={handleTagWorksType} align="end" />
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-3 text-xs">
                                <div>
                                  <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Supplier</p>
                                  <p className="truncate text-foreground mt-0.5">{supplierName(req.supplierId, 'Unknown')}</p>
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

                              <RequisitionMobileActions req={req} actions={actions} {...rowHandlers} />
                            </div>
                          </MobileCardItem>
                        );
                      })}
                    </MobileCardList>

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

                {totalCount > 0 && totalPages <= 1 && (
                  <div className="text-sm text-muted-foreground px-5 py-3 border-t border-border bg-muted/50">
                    Showing all <span className="font-medium text-foreground">{totalCount}</span> requisitions
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>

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
                  isEmailing={emailPendingId === selectedRequisition}
                />
              ) : (
                <p className="text-muted-foreground">Could not load requisition details.</p>
              )}
            </DialogContent>
          </Dialog>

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
                    <p>Project: {projectName(requisitionToCancel.projectId)}</p>
                    <p>Supplier: {supplierName(requisitionToCancel.supplierId, `Supplier ${requisitionToCancel.supplierId}`)}</p>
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

          <RequisitionApprovalDialog
            isOpen={approvalTarget !== null}
            onClose={() => setApprovalTarget(null)}
            requisitionId={approvalTarget?.id ?? null}
            startWithReject={approvalTarget?.reject}
          />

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
