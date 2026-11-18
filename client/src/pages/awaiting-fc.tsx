import { useQuery } from "@tanstack/react-query";
import { Requisition, Project, Supplier } from "@shared/schema";
import { usePermissions } from "@/hooks/usePermissions";
import RequisitionApprovalDialog from "@/components/requisitions/RequisitionApprovalDialog";
import { getRequisitionActions } from "@/components/requisitions/requisitionHelpers";
import { Button } from "@/components/ui/button";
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
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { ClipboardCheck, CheckCircle, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { differenceInCalendarDays } from "date-fns";

function HeroStat({ label, value, hint, tone = "neutral", testId }: {
  label: string;
  value: string;
  hint?: string;
  tone?: "neutral" | "warning";
  testId: string;
}) {
  return (
    <div className="min-w-[9rem] flex-1 rounded-lg px-3 py-2" data-testid={testId}>
      <span className="block text-[11px] uppercase tracking-wider text-slate-400">{label}</span>
      <span className={`block text-2xl font-bold tabular-nums ${tone === "warning" ? "text-orange-300" : "text-white"}`}>{value}</span>
      {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
    </div>
  );
}

export default function AwaitingFC() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const [requisitionToApprove, setRequisitionToApprove] = useState<number | null>(null);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 50;

  // Intended for the Financial Controller (and admin acting as FC).
  const canAccess = can("requisitions.approve_financial");

  // Same query shape as the Requisitions page, filtered to the Awaiting-FC queue.
  const queryParams = new URLSearchParams();
  queryParams.set("page", String(page));
  queryParams.set("pageSize", String(pageSize));
  queryParams.set("status", "contracts_approved");

  const { data, isLoading } = useQuery<{
    requisitions: Requisition[];
    totalCount: number;
    statusCounts: { contracts_approved: number; [key: string]: number };
  }>({
    queryKey: ["/api/requisitions", "awaiting-fc", page],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/requisitions?${queryParams.toString()}`);
      return await response.json();
    },
    enabled: canAccess,
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnMount: true,
    refetchOnReconnect: true,
  });

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
    enabled: canAccess,
    staleTime: 15 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ["/api/suppliers"],
    enabled: canAccess,
    staleTime: 15 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const requisitions = data?.requisitions ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  useEffect(() => {
    if (data && page > totalPages) setPage(totalPages);
  }, [data, page, totalPages]);
  const pageValue = requisitions.reduce((sum, r) => sum + parseFloat(r.totalAmount.toString()), 0);
  const oldest = requisitions.reduce<Requisition | null>((a, r) => (!a || r.requestDate < a.requestDate ? r : a), null);
  const oldestDays = oldest ? Math.max(0, differenceInCalendarDays(new Date(), new Date(oldest.requestDate))) : null;
  const reviewLabel = (req: Requisition) => (getRequisitionActions(req, user, can).canApprove ? "Review & Approve" : "Review");

  const handleReview = (id: number) => {
    setRequisitionToApprove(id);
    setShowApprovalDialog(true);
  };

  const handleCloseApprovalDialog = () => {
    setShowApprovalDialog(false);
    setRequisitionToApprove(null);
  };

  if (!canAccess) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Awaiting Financial Controller"
          subtitle="Requisitions waiting for Financial Controller review."
        />
        <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
          <EmptyState
            icon={ShieldAlert}
            title="Access restricted"
            description="This workspace is only available to the Financial Controller and administrators."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl bg-[#161b29] p-5 text-white shadow-sm md:p-7">
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-blue-600/50 blur-3xl" />
        <div className="pointer-events-none absolute -right-5 -top-10 h-44 w-44 rounded-full bg-violet-500/35 blur-3xl" />
        <div className="relative z-10">
          <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight md:text-3xl">
            <ClipboardCheck className="h-8 w-8 shrink-0" />
            Awaiting Financial Controller
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Review each contracts-approved requisition, add an allocation note for the finance team, then approve. It is then sent to Finance to raise the PO.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-1 gap-y-2">
            <HeroStat label="Waiting" value={String(totalCount)} testId="kpi-fc-waiting" />
            <HeroStat label="Value on this page" value={formatCurrency(pageValue)} testId="kpi-fc-value" />
            <HeroStat
              label="Oldest waiting"
              value={oldestDays === null ? "–" : oldestDays === 0 ? "Today" : `${oldestDays} day${oldestDays === 1 ? "" : "s"}`}
              hint={oldest?.requisitionNumber}
              tone={oldestDays !== null && oldestDays >= 3 ? "warning" : "neutral"}
              testId="kpi-fc-oldest"
            />
          </div>
        </div>
      </div>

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
              <ResponsiveTable>
                <ResponsiveTableHeader className="bg-muted/80">
                  <ResponsiveTableRow>
                    <ResponsiveTableHeaderCell essential className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Requisition #</ResponsiveTableHeaderCell>
                    <ResponsiveTableHeaderCell essential className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Project</ResponsiveTableHeaderCell>
                    <ResponsiveTableHeaderCell hideOnMobile className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Supplier</ResponsiveTableHeaderCell>
                    <ResponsiveTableHeaderCell hideOnMobile className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Requested</ResponsiveTableHeaderCell>
                    <ResponsiveTableHeaderCell essential className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Total</ResponsiveTableHeaderCell>
                    <ResponsiveTableHeaderCell essential className="text-muted-foreground font-semibold text-xs uppercase tracking-wide">Status</ResponsiveTableHeaderCell>
                    <ResponsiveTableHeaderCell essential className="text-right min-w-[140px] action-column-fixed text-muted-foreground font-semibold text-xs uppercase tracking-wide">Actions</ResponsiveTableHeaderCell>
                  </ResponsiveTableRow>
                </ResponsiveTableHeader>
                <ResponsiveTableBody>
                  {requisitions.map((req) => (
                    <ResponsiveTableRow key={req.id} className="border-l-4 border-l-blue-400 hover:bg-muted/50">
                      <ResponsiveTableCell essential className="font-semibold font-mono text-foreground text-truncate-responsive">{req.requisitionNumber}</ResponsiveTableCell>
                      <ResponsiveTableCell essential className="text-foreground text-truncate-responsive">{projects.find((p) => p.id === req.projectId)?.name || `Project ${req.projectId}`}</ResponsiveTableCell>
                      <ResponsiveTableCell hideOnMobile className="text-muted-foreground text-truncate-responsive">{suppliers.find((s) => s.id === req.supplierId)?.name || `Supplier ${req.supplierId}`}</ResponsiveTableCell>
                      <ResponsiveTableCell hideOnMobile className="text-muted-foreground">{formatDate(req.requestDate)}</ResponsiveTableCell>
                      <ResponsiveTableCell essential className="font-semibold text-foreground">{formatCurrency(parseFloat(req.totalAmount.toString()))}</ResponsiveTableCell>
                      <ResponsiveTableCell essential>
                        <StatusBadge status={req.status} variant="compact" />
                      </ResponsiveTableCell>
                      <ResponsiveTableCell essential className="text-right action-column-fixed">
                        <ResponsiveTableActions>
                          <Button
                            size="sm"
                            className="h-9 bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                            onClick={() => handleReview(req.id)}
                            data-testid={`button-fc-review-${req.id}`}
                          >
                            <CheckCircle className="h-4 w-4 mr-1.5" />
                            {reviewLabel(req)}
                          </Button>
                        </ResponsiveTableActions>
                      </ResponsiveTableCell>
                    </ResponsiveTableRow>
                  ))}
                </ResponsiveTableBody>
              </ResponsiveTable>
            </div>

            {/* Mobile Card View */}
            <MobileCardList>
              {requisitions.map((req) => (
                <MobileCardItem
                  key={req.id}
                  onClick={() => handleReview(req.id)}
                  className="border-l-4 border-l-indigo-400 ring-2 ring-indigo-400 border-indigo-300 bg-indigo-50/30 rounded-xl shadow-sm border"
                >
                  <div className="space-y-3">
                    <div className="-mx-4 -mt-4 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 rounded-t-xl bg-indigo-500 text-white">
                      <CheckCircle className="h-3.5 w-3.5" />
                      Awaiting Your Review
                    </div>
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-sm font-semibold font-mono text-foreground">{req.requisitionNumber}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{projects.find((p) => p.id === req.projectId)?.name || `Project ${req.projectId}`}</p>
                      </div>
                      <StatusBadge status={req.status} variant="compact" />
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Supplier</p>
                        <p className="truncate text-foreground mt-0.5">{suppliers.find((s) => s.id === req.supplierId)?.name || "Unknown"}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Total</p>
                        <p className="font-semibold text-foreground mt-0.5">{formatCurrency(parseFloat(req.totalAmount.toString()))}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Requested</p>
                        <p className="text-muted-foreground mt-0.5">{formatDate(req.requestDate)}</p>
                      </div>
                    </div>
                    <div className="flex pt-3 border-t border-indigo-200 mt-2">
                      <Button
                        variant="default"
                        className="flex-1 h-14 bg-indigo-600 hover:bg-indigo-700 text-white text-base font-semibold rounded-xl shadow-md active:scale-95 transition-transform"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleReview(req.id);
                        }}
                        data-testid={`button-mobile-fc-review-${req.id}`}
                      >
                        <CheckCircle className="h-5 w-5 mr-2" />
                        {reviewLabel(req)}
                      </Button>
                    </div>
                  </div>
                </MobileCardItem>
              ))}
            </MobileCardList>

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-4 border-t border-border bg-muted/50">
                <span className="text-sm text-muted-foreground">
                  Page <span className="font-medium">{page}</span> of <span className="font-medium">{totalPages}</span> ({totalCount} requisitions)
                </span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                    Previous
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <EmptyState
            icon={ClipboardCheck}
            title="No requisitions awaiting Financial Controller review"
            description="When a requisition is approved by Contracts, it will appear here for your allocation note and approval."
          />
        )}
      </div>

      <RequisitionApprovalDialog
        requisitionId={requisitionToApprove}
        isOpen={showApprovalDialog}
        onClose={handleCloseApprovalDialog}
      />
    </div>
  );
}
