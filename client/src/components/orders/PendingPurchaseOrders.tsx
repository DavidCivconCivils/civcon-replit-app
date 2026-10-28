import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { PurchaseOrder, Project, Supplier } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { formatCurrency } from "@/lib/utils";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Eye, CheckCircle, Loader2 } from "lucide-react";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";

type PendingOrder = PurchaseOrder & { supplier?: Supplier | null; project?: Project | null };

interface PendingPurchaseOrdersProps {
  orders: PendingOrder[];
  isLoading: boolean;
  onView: (id: number) => void;
}

export default function PendingPurchaseOrders({ orders, isLoading, onView }: PendingPurchaseOrdersProps) {
  const { toast } = useToast();
  const [orderToIssue, setOrderToIssue] = useState<PendingOrder | null>(null);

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
        description: getApiErrorMessage(error, "Failed to issue purchase order."),
        variant: "destructive",
      });
    },
    onSettled: () => setOrderToIssue(null),
  });
  const issuingId = issuePoMutation.isPending ? issuePoMutation.variables : null;

  return (
    <>
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold">Pending Purchase Orders</h2>
      </div>
      <p className="text-sm text-muted-foreground -mt-2">
        Read the Financial Controller's allocation note, enter the item into QuickBooks against the correct code, then issue the PO to complete the requisition.
      </p>

      {isLoading ? (
        <div className="bg-card rounded-lg shadow p-4">
          <LoadingCardGrid cardCount={4} />
        </div>
      ) : orders.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {orders.map((order) => (
            <div key={order.id} className="bg-card rounded-lg shadow p-4 flex flex-col gap-3" data-testid={`card-pending-po-${order.id}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono font-medium">{order.poNumber}</p>
                  <p className="text-sm text-muted-foreground">
                    {order.supplier?.name || 'Unknown Supplier'} · {order.project?.name || 'Unknown Project'}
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
                  onClick={() => onView(order.id)}
                  data-testid={`button-view-pending-po-${order.id}`}
                >
                  <Eye className="h-4 w-4 mr-1" /> View
                </Button>
                <Button
                  size="sm"
                  onClick={() => setOrderToIssue(order)}
                  disabled={issuingId === order.id}
                  data-testid={`button-issue-po-${order.id}`}
                >
                  {issuingId === order.id ? (
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  ) : (
                    <CheckCircle className="h-4 w-4 mr-1" />
                  )}
                  Issue PO / Mark entered in QuickBooks
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-card rounded-lg shadow p-8 text-center text-muted-foreground">
          No pending purchase orders. New Pending POs appear here automatically when a Financial Controller approves a requisition.
        </div>
      )}

      <AlertDialog open={orderToIssue !== null} onOpenChange={(open) => { if (!open && !issuePoMutation.isPending) setOrderToIssue(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Issue {orderToIssue?.poNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm the item has been entered into QuickBooks. Issuing completes the requisition and cannot be undone from here.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={issuePoMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={issuePoMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (orderToIssue && !issuePoMutation.isPending) issuePoMutation.mutate(orderToIssue.id);
              }}
              data-testid="button-confirm-issue-po"
            >
              {issuePoMutation.isPending ? "Issuing..." : "Issue PO"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
