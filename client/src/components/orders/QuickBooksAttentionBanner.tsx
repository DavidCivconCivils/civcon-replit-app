// Sits above the PO list while any issued PO still needs to get into QuickBooks:
// how many, how much, why, a one-click filter and a bulk send.
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Send } from "lucide-react";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { QB_ATTENTION_LABEL, QB_BULK_LIMIT, type QbAttention } from "@shared/quickbooksFlag";
import type { PurchaseOrderWithRelations } from "./purchaseOrderListTypes";

const REASONS: QbAttention[] = ["rejected", "not_sent", "manual_entry"];

interface Props {
  orders: PurchaseOrderWithRelations[];
  isFiltered: boolean;
  onToggleFilter: () => void;
}

export function QuickBooksAttentionBanner({ orders, isFiltered, onToggleFilter }: Props) {
  const { toast } = useToast();
  const { can } = usePermissions();

  const bulkSend = useMutation({
    mutationFn: async (ids: number[]): Promise<{ sent: number; failed: number; skipped: number }> =>
      (await apiRequest("POST", "/api/purchase-orders/quickbooks-sync-bulk", { ids })).json(),
    onSuccess: ({ sent, failed, skipped }) => {
      const left = failed + skipped;
      toast({
        title: `${sent} sent to QuickBooks`,
        description: left ? `${left} couldn't be sent. Each one shows the reason in the list.` : undefined,
        variant: left ? "destructive" : undefined,
      });
    },
    onError: (error) => toast({ title: "Couldn't send to QuickBooks", description: formatApiError(error), variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/purchase-orders"] }),
  });

  const flagged = orders.filter((order) => order.qbAttention);
  if (!can("quickbooks.view") || flagged.length === 0) return null;

  const total = flagged.reduce((sum, order) => sum + (Number(order.totalAmount) || 0), 0);
  // Orders that need entering by hand can't be sent from here.
  const sendable = flagged.filter((order) => order.qbAttention !== "manual_entry").slice(0, QB_BULK_LIMIT);

  return (
    <div role="status" className="flex flex-col gap-3 rounded-lg border border-amber-500 bg-amber-500/10 p-3 sm:flex-row sm:items-center sm:p-4" data-testid="banner-quickbooks-attention">
      <AlertTriangle className="hidden h-5 w-5 shrink-0 text-amber-600 sm:block" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {flagged.length} issued PO{flagged.length === 1 ? " isn't" : "s aren't"} in QuickBooks ({formatCurrency(total)})
        </p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {REASONS.map((reason) => {
            const count = flagged.filter((order) => order.qbAttention === reason).length;
            return count ? (
              <Badge key={reason} className={reason === "rejected" ? "badge-soft-danger" : "badge-soft-warning"}>
                {count} {QB_ATTENTION_LABEL[reason].toLowerCase()}
              </Badge>
            ) : null;
          })}
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" variant="outline" size="sm" onClick={onToggleFilter} aria-pressed={isFiltered}>
          {isFiltered ? "Show all orders" : "Show only these"}
        </Button>
        {can("quickbooks.push") && sendable.length > 0 && (
          <Button type="button" size="sm" disabled={bulkSend.isPending} onClick={() => bulkSend.mutate(sendable.map((order) => order.id))}>
            {bulkSend.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            {bulkSend.isPending ? "Sending…" : `Send ${sendable.length} to QuickBooks`}
          </Button>
        )}
      </div>
    </div>
  );
}
