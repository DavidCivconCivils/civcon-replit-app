import { Requisition } from "@shared/schema";
import { RequisitionDesktopActions, RequisitionMobileActions, RequisitionRowHandlers, WorksTypeTag, getStageHighlight } from "./RequisitionRowActions";
import { getRequisitionActions } from "./requisitionHelpers";
import { usePermissions } from "@/hooks/usePermissions";
import { getStatusBorderClass } from "./requisitionsListConfig";
import { Button } from "@/components/ui/button";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, ResponsiveTableActions, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { formatCurrency, formatDate } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { PerformanceBadge } from "@/components/ui/performance-badge";
import { calculateOrderPerformance } from "@/lib/orderPerformance";
import { CheckCircle } from "lucide-react";

type ActionUser = Parameters<typeof getRequisitionActions>[1];

interface RequisitionsListViewProps {
  requisitions: Requisition[];
  user: ActionUser;
  rowHandlers: RequisitionRowHandlers;
  projectName: (id: number | null) => string;
  supplierName: (id: number | null, fallback: string) => string;
  onTagWorksType: (id: number, worksType: string | null) => void;
  onPreview: (id: number) => void;
}

export function RequisitionsListView({
  requisitions,
  user,
  rowHandlers,
  projectName,
  supplierName,
  onTagWorksType,
  onPreview,
}: RequisitionsListViewProps) {
  const { can } = usePermissions();
  return (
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
              const actions = getRequisitionActions(req, user, can);
              return (
                <ResponsiveTableRow key={req.id} className={`${getStatusBorderClass(req.status)} hover:bg-muted/50`}>
                  <ResponsiveTableCell essential className="font-semibold font-mono text-foreground text-truncate-responsive">{req.requisitionNumber}</ResponsiveTableCell>
                  <ResponsiveTableCell essential className="text-foreground text-truncate-responsive min-w-[160px] max-w-[240px]">{projectName(req.projectId)}</ResponsiveTableCell>
                  <ResponsiveTableCell hideOnMobile className="text-muted-foreground text-truncate-responsive min-w-[140px] max-w-[220px]">{supplierName(req.supplierId, `Supplier ${req.supplierId}`)}</ResponsiveTableCell>
                  <ResponsiveTableCell hideOnMobile>
                    <WorksTypeTag requisitionId={req.id} worksType={req.worksType} label={req.requisitionNumber} canTag={actions.canTagWorksType} onTag={onTagWorksType} />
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
          const actions = getRequisitionActions(req, user, can);
          const highlight = getStageHighlight(actions.approvalStage);
          return (
            <MobileCardItem
              key={req.id}
              onClick={() => onPreview(req.id)}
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
                    <WorksTypeTag requisitionId={req.id} worksType={req.worksType} label={req.requisitionNumber} canTag={actions.canTagWorksType} onTag={onTagWorksType} align="end" />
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
    </>
  );
}

interface RequisitionsPaginationProps {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
  setCurrentPage: (updater: (p: number) => number) => void;
}

export function RequisitionsPagination({ currentPage, totalPages, totalCount, pageSize, setCurrentPage }: RequisitionsPaginationProps) {
  return (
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
  );
}
