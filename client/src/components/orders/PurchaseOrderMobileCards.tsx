import { Button } from "@/components/ui/button";
import { ResponsiveTableActions, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { PerformanceBadge } from "@/components/ui/performance-badge";
import { formatCurrency } from "@/lib/utils";
import { Eye, Edit, Mail, Square, CheckSquare, Trash2, Loader2 } from "lucide-react";
import { EmailDeliveryIndicator } from "./EmailDeliveryIndicator";
import { QuickBooksSyncBadge } from "./QuickBooksSyncBadge";
import { performanceFor, qbStripe, requisitionLabel, issueDateLabel, type PurchaseOrderListProps } from "./purchaseOrderListTypes";

export function PurchaseOrderMobileCards({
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
}: PurchaseOrderListProps) {
  return (
    <MobileCardList>
      {orders.map((order) => {
        const performance = performanceFor(order);
        const isSelected = selectedOrders.includes(order.id);
        return (
          <MobileCardItem key={order.id} onClick={() => onPreview(order.id)}>
            <div className={qbStripe(order) ? `space-y-3 border-l-4 pl-3 ${qbStripe(order)!.card}` : "space-y-3"}>
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-responsive-sm font-medium font-mono">{order.poNumber}</p>
                  <p className="text-responsive-xs text-muted-foreground">{order.supplier?.name || 'Unknown Supplier'}</p>
                  <QuickBooksSyncBadge order={order} />
                </div>
                {isMultiSelectMode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectOrder(order.id);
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
                  {renderWorksTypeTag(order)}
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
                      onPreview(order.id);
                    }}
                  >
                    <Eye className="icon-responsive-sm" />
                  </Button>
                  {canEdit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="btn-action"
                        aria-label={`Edit ${order.poNumber}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(order.id);
                        }}
                      >
                        <Edit className="icon-responsive-sm" />
                      </Button>
                  )}
                  {canEmail && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="btn-action"
                        aria-label={`Email ${order.poNumber}`}
                        disabled={emailingId === order.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onEmail(order.id);
                        }}
                      >
                        {emailingId === order.id ? <Loader2 className="icon-responsive-sm animate-spin" /> : <Mail className="icon-responsive-sm" />}
                      </Button>
                  )}
                  {canDelete && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="btn-action text-red-600 hover:text-red-700 hover:bg-red-50"
                        aria-label={`Delete ${order.poNumber}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(order);
                        }}
                        disabled={isDeleting}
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
  );
}
