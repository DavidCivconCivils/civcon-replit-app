// Sits above the PO list while any issued PO still needs to get into QuickBooks:
// how many, how much, why, a one-click filter and a bulk send.
import { useEffect, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Send, SearchCheck } from "lucide-react";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { QB_ATTENTION_LABEL, QB_BULK_LIMIT, type QbAttention, type QbCheckSummary } from "@shared/quickbooksFlag";
import type { PurchaseOrderWithRelations } from "./purchaseOrderListTypes";

const REASONS: QbAttention[] = ["rejected", "not_sent", "manual_entry", "waiting_connection", "mismatch", "possible_duplicate"];
/** Reasons the bulk send can fix (the rest need a person or a connection first). */
const SENDABLE: QbAttention[] = ["rejected", "not_sent"];

interface CatchUpStatus { running: boolean; connected: boolean; last: QbCheckSummary | null }

function summaryText(last: QbCheckSummary): string {
  const when = new Date(last.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  if (last.realmChanged) return `Reconnected to a different QuickBooks company file (${when}). Nothing was checked or sent. Run "Check QuickBooks" once you're sure it's the right one.`;
  return `Last QuickBooks check, ${when}: ${last.linked} already in QuickBooks, ${last.sent} sent, ${last.needYou} need you.`;
}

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

  const canView = can("quickbooks.view");
  const { data: status } = useQuery<CatchUpStatus>({
    queryKey: ["/api/quickbooks/catch-up"],
    enabled: canView,
    refetchInterval: (query) => (query.state.data?.running ? 3000 : false),
  });
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && status && !status.running) queryClient.invalidateQueries({ queryKey: ["/api/purchase-orders"] });
    wasRunning.current = !!status?.running;
  }, [status]);

  const check = useMutation({
    mutationFn: async () => apiRequest("POST", "/api/quickbooks/catch-up"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/quickbooks/catch-up"] }),
    onError: (error) => toast({ title: "Couldn't check QuickBooks", description: formatApiError(error), variant: "destructive" }),
  });
  const checking = check.isPending || !!status?.running;
  const checkButton = can("quickbooks.push") && status?.connected && (
    <Button type="button" variant="outline" size="sm" disabled={checking} onClick={() => check.mutate()} data-testid="button-quickbooks-check">
      {checking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <SearchCheck className="mr-2 h-4 w-4" />}
      {checking ? "Checking…" : "Check QuickBooks"}
    </Button>
  );

  const flagged = orders.filter((order) => order.qbAttention);
  if (!canView) return null;
  if (flagged.length === 0) {
    if (!status?.last) return null;
    return (
      <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm text-muted-foreground sm:flex-row sm:items-center" data-testid="text-quickbooks-last-check">
        <p className="flex-1">{summaryText(status.last)}</p>
        {checkButton}
      </div>
    );
  }

  const total = flagged.reduce((sum, order) => sum + (Number(order.totalAmount) || 0), 0);
  // Orders that need entering by hand can't be sent from here.
  const sendable = flagged.filter((order) => SENDABLE.includes(order.qbAttention as QbAttention)).slice(0, QB_BULK_LIMIT);

  return (
    <div role="status" className="flex flex-col gap-3 rounded-lg border border-amber-500 bg-amber-500/10 p-3 sm:flex-row sm:items-center sm:p-4" data-testid="banner-quickbooks-attention">
      <AlertTriangle className="hidden h-5 w-5 shrink-0 text-amber-600 sm:block" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {flagged.length} issued PO{flagged.length === 1 ? " needs" : "s need"} a look in QuickBooks ({formatCurrency(total)})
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
        {status?.last && <p className="mt-1 text-xs text-muted-foreground">{summaryText(status.last)}</p>}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        {checkButton}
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
