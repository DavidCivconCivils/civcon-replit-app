import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import { Requisition, Project, Supplier } from "@shared/schema";
import { usePermissions } from "@/hooks/usePermissions";
import RequisitionForm from "@/components/requisitions/RequisitionForm";
import RequisitionPreview from "@/components/requisitions/RequisitionPreview";
import RequisitionApprovalDialog from "@/components/requisitions/RequisitionApprovalDialog";
import RequisitionViewEditLightweight from "@/components/requisitions/RequisitionViewEditLightweight";
import { getApiErrorMessage, triggerBlobDownload } from "@/components/requisitions/requisitionHelpers";
import { STATUS_TABS, EMPTY_COUNTS, StatusCounts } from "@/components/requisitions/requisitionsListConfig";
import { RequisitionsFilterBar, ActiveFilterChips } from "@/components/requisitions/RequisitionsFilterBar";
import { RequisitionsListView, RequisitionsPagination } from "@/components/requisitions/RequisitionsListView";
import { CancelRequisitionDialog } from "@/components/requisitions/CancelRequisitionDialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, FileText, XCircle, ArrowLeft } from "lucide-react";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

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
  const { toast } = useToast();
  const { user } = useAuth();

  const { can } = usePermissions();
  const canCreate = can("requisitions.create");
  const visibleTabs = STATUS_TABS.filter((t) => !t.permission || can(t.permission));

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
      if (canCreate) setShowForm(true);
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
        {canCreate && (
          <Button
            className="shrink-0 flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md hover:shadow-lg px-5 py-2.5 font-medium"
            onClick={handleShowForm}
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">New Requisition</span>
            <span className="sm:hidden">New</span>
          </Button>
        )}
      </div>

      {showForm ? (
        <RequisitionForm onSuccess={handleCloseForm} />
      ) : (
        <>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <RequisitionsFilterBar
              visibleTabs={visibleTabs}
              statusCounts={statusCounts}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              worksTypeFilter={worksTypeFilter}
              setWorksTypeFilter={setWorksTypeFilter}
            />

            <TabsContent value={activeTab} className="mt-5">
              {hasActiveFilters && (
                <ActiveFilterChips
                  activeTab={activeTab}
                  searchTerm={searchTerm}
                  projectFilter={projectFilter}
                  projectFilterName={projects.find((p) => String(p.id) === projectFilter)?.name}
                  worksTypeFilter={worksTypeFilter}
                  onClearTab={() => setActiveTab("all")}
                  onClearSearch={() => setSearchTerm("")}
                  onClearProject={() => setProjectFilter(null)}
                  onClearWorksType={() => setWorksTypeFilter("all")}
                  onClearAll={clearAllFilters}
                />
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
                    <RequisitionsListView
                      requisitions={requisitions}
                      user={user}
                      rowHandlers={rowHandlers}
                      projectName={projectName}
                      supplierName={supplierName}
                      onTagWorksType={handleTagWorksType}
                      onPreview={handlePreviewRequisition}
                    />

                    {totalPages > 1 && (
                      <RequisitionsPagination
                        currentPage={currentPage}
                        totalPages={totalPages}
                        totalCount={totalCount}
                        pageSize={pageSize}
                        setCurrentPage={setCurrentPage}
                      />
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
                    action={canCreate ? { label: "New Requisition", onClick: handleShowForm, icon: Plus } : undefined}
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

          <CancelRequisitionDialog
            open={showCancelDialog}
            onOpenChange={setShowCancelDialog}
            requisition={requisitionToCancel}
            projectName={projectName}
            supplierName={supplierName}
            onKeep={() => {
              setShowCancelDialog(false);
              setRequisitionToCancel(null);
            }}
            onConfirm={() => requisitionToCancel && cancelRequisitionMutation.mutate(requisitionToCancel.id)}
            isPending={cancelRequisitionMutation.isPending}
          />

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
