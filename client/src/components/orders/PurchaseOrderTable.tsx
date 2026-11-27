import { Button } from "@/components/ui/button";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, ResponsiveTableActions } from "@/components/ui/responsive-table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { PerformanceBadge } from "@/components/ui/performance-badge";
import { formatCurrency } from "@/lib/utils";
import { Eye, Edit, Mail, Square, CheckSquare, Trash2, MoreVertical } from "lucide-react";
import { EmailDeliveryIndicator } from "./EmailDeliveryIndicator";
import { QuickBooksSyncBadge } from "./QuickBooksSyncBadge";
import { performanceFor, qbStripe, requisitionLabel, issueDateLabel, type PurchaseOrderListProps } from "./purchaseOrderListTypes";

interface PurchaseOrderTableProps extends PurchaseOrderListProps {
  allSelected: boolean;
  onToggleSelectAll: () => void;
}

export function PurchaseOrderTable({
  orders,
  isMultiSelectMode,
  selectedOrders,
  onSelectOrder,
  onPreview,
  onEdit,
  onEmail,
  onDelete,
  emailingId,
  isDeleting,
  canEdit,
  canEmail,
  canDelete,
  emailStatus,
  renderWorksTypeTag,
  allSelected,
  onToggleSelectAll,
}: PurchaseOrderTableProps) {
  return (
    <div className="hidden sm:block">
      <ResponsiveTable>
        <ResponsiveTableHeader>
          <ResponsiveTableRow>
            {isMultiSelectMode && (
              <ResponsiveTableHeaderCell essential className="w-12">
                <button
                  type="button"
                  onClick={onToggleSelectAll}
                  className="p-1 touch-target-44"
                  aria-label={allSelected ? "Deselect all orders" : "Select all orders"}
                >
                  {allSelected ? <CheckSquare className="icon-responsive-sm" /> : <Square className="icon-responsive-sm" />}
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
          {orders.map((order) => {
            const performance = performanceFor(order);
            const isSelected = selectedOrders.includes(order.id);
            return (
              <ResponsiveTableRow key={order.id} className={qbStripe(order)?.row}>
                {isMultiSelectMode && (
                  <ResponsiveTableCell essential>
                    <button
                      type="button"
                      onClick={() => onSelectOrder(order.id)}
                      className="p-1 touch-target-44"
                      aria-label={`${isSelected ? 'Deselect' : 'Select'} ${order.poNumber}`}
                      aria-pressed={isSelected}
                    >
                      {isSelected ? <CheckSquare className="icon-responsive-sm text-primary" /> : <Square className="icon-responsive-sm" />}
                    </button>
                  </ResponsiveTableCell>
                )}
                <ResponsiveTableCell essential className="font-medium font-mono text-truncate-responsive">
                  {order.poNumber}
                  <div className="font-sans"><QuickBooksSyncBadge order={order} /></div>
                </ResponsiveTableCell>
                <ResponsiveTableCell hideOnMobile className="font-mono">{requisitionLabel(order)}</ResponsiveTableCell>
                <ResponsiveTableCell essential className="font-medium text-truncate-responsive">{order.supplier?.name || 'Unknown'}</ResponsiveTableCell>
                <ResponsiveTableCell hideOnMobile>{renderWorksTypeTag(order)}</ResponsiveTableCell>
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
                            onClick={() => onPreview(order.id)}
                            aria-label={`View ${order.poNumber}`}
                            data-testid={`button-preview-order-${order.id}`}
                          >
                            <Eye className="icon-responsive-sm" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>View Details</TooltipContent>
                      </Tooltip>

                      {(canEdit || canEmail || canDelete) && (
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
                            {canEdit && (
                              <DropdownMenuItem onClick={() => onEdit(order.id)}>
                                <Edit size={14} className="mr-2" />
                                Edit Purchase Order
                              </DropdownMenuItem>
                            )}
                            {canEmail && (
                              <DropdownMenuItem disabled={emailingId === order.id} onClick={() => onEmail(order.id)}>
                                <Mail size={14} className="mr-2" />
                                {emailingId === order.id ? "Sending..." : "Email Purchase Order"}
                              </DropdownMenuItem>
                            )}
                            {canDelete && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => onDelete(order)}
                                  disabled={isDeleting}
                                >
                                  <Trash2 size={14} className="mr-2" />
                                  Delete Purchase Order
                                </DropdownMenuItem>
                              </>
                            )}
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
  );
}
