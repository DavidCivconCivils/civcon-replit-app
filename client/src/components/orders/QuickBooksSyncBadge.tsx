// Shows whether an issued PO reached QuickBooks, with Retry / Send / Mark as entered for finance.
// In lists, every PO that still needs QuickBooks is badged with the reason; older POs that
// predate the QuickBooks link stay quiet.
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { QB_ATTENTION_LABEL, readableQbError, type QbAttention } from "@shared/quickbooksFlag";
import SupplierVendorPicker from "@/components/requisitions/SupplierVendorPicker";
import { CheckCircle2, AlertTriangle, Loader2, RefreshCw } from "lucide-react";

interface Props {
  order: { id: number; supplierId?: number | null; status?: string | null; qbSyncStatus?: string | null; qbSyncError?: string | null; qbReviewNote?: string | null; qbAttention?: QbAttention | null };
  /** Preview mode: always show the state and offer Send / Retry */
  detailed?: boolean;
}

export function QuickBooksSyncBadge({ order, detailed = false }: Props) {
  const { toast } = useToast();
  const { can } = usePermissions();
  const status = order.qbSyncStatus ?? "not_sent";

  const sync = useMutation({
    mutationFn: async (): Promise<{ status: string; error?: string }> =>
      (await apiRequest("POST", `/api/purchase-orders/${order.id}/quickbooks-sync`)).json(),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/purchase-orders"] });
      if (result.status === "sent") {
        toast({ title: "Sent to QuickBooks", description: "The purchase order is now in QuickBooks." });
      } else if (result.status === "skipped") {
        toast({ title: "Not sent", description: result.error ?? "QuickBooks isn't connected for this company.", variant: "destructive" });
      } else {
        toast({ title: "QuickBooks rejected it", description: result.error ?? "Please check the details and try again.", variant: "destructive" });
      }
    },
    onError: (error) => {
      toast({ title: "Couldn't reach QuickBooks", description: formatApiError(error), variant: "destructive" });
    },
  });

  const markManual = useMutation({
    mutationFn: async () => apiRequest("POST", `/api/purchase-orders/${order.id}/quickbooks-manual`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/purchase-orders"] });
      toast({ title: "Marked as entered", description: "This purchase order is no longer flagged." });
    },
    onError: (error) => {
      toast({ title: "Couldn't mark it", description: formatApiError(error), variant: "destructive" });
    },
  });

  const dismiss = useMutation({
    mutationFn: async () => apiRequest("POST", `/api/purchase-orders/${order.id}/quickbooks-review/dismiss`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/purchase-orders"] }),
    onError: (error) => toast({ title: "Couldn't clear the warning", description: formatApiError(error), variant: "destructive" }),
  });

  const attention = order.qbAttention ?? null;
  const waiting = attention === "waiting_connection";
  const review = attention === "mismatch" || attention === "possible_duplicate";
  const done = status === "sent" || status === "manual";

  if (order.status === "cancelled" || order.status === "pending") return null;
  if (!detailed && !done && !attention) return null;

  const canPush = can("quickbooks.push");
  // Nothing can be sent until QuickBooks is connected again.
  const retry = canPush && !done && !waiting && !review && (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-6 px-2 text-xs"
      disabled={sync.isPending}
      onClick={(e) => { e.stopPropagation(); sync.mutate(); }}
      data-testid={`button-quickbooks-sync-${order.id}`}
    >
      {sync.isPending ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <RefreshCw className="h-3 w-3 mr-1" />}
      {status === "failed" ? "Retry" : "Send to QuickBooks"}
    </Button>
  );

  const markEntered = canPush && !done && !review && (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="h-6 px-2 text-xs"
      disabled={markManual.isPending || sync.isPending}
      onClick={(e) => {
        e.stopPropagation();
        markManual.mutate();
      }}
      data-testid={`button-quickbooks-manual-${order.id}`}
    >
      Mark as entered by hand
    </Button>
  );

  const badge =
    review ? (
      <Badge className="badge-soft-warning gap-1"><AlertTriangle className="h-3 w-3" /> QuickBooks: {QB_ATTENTION_LABEL[attention!]}</Badge>
    ) : status === "sent" ? (
      <Badge className="badge-soft-success gap-1"><CheckCircle2 className="h-3 w-3" /> In QuickBooks</Badge>
    ) : status === "manual" ? (
      <Badge variant="outline" className="gap-1 text-muted-foreground"><CheckCircle2 className="h-3 w-3" /> Entered by hand</Badge>
    ) : attention ? (
      <Badge className={`gap-1 ${attention === "rejected" ? "badge-soft-danger" : "badge-soft-warning"}`}>
        <AlertTriangle className="h-3 w-3" /> QuickBooks: {QB_ATTENTION_LABEL[attention]}
      </Badge>
    ) : status === "failed" ? (
      <Badge className="badge-soft-danger gap-1"><AlertTriangle className="h-3 w-3" /> QuickBooks failed</Badge>
    ) : status === "skipped" ? (
      <Badge variant="outline" className="gap-1 text-muted-foreground">Not sent to QuickBooks</Badge>
    ) : (
      <Badge variant="outline" className="gap-1 text-muted-foreground">Not in QuickBooks</Badge>
    );

  const message = review
    ? order.qbReviewNote ?? null
    : waiting
    ? "QuickBooks isn't connected. This will be checked and sent once it is."
    : status === "failed" || status === "skipped"
      ? order.qbSyncError
        ? readableQbError(order.qbSyncError) // errors saved before this was tidied at source
        : attention === "not_sent" ? "QuickBooks wasn't connected when this was issued." : null
      : null;

  return (
    <div className="inline-flex flex-col items-start gap-1" onClick={(e) => e.stopPropagation()}>
      <div className="inline-flex items-center gap-2 flex-wrap">
        {badge}
        {detailed && retry}
        {detailed && markEntered}
        {review && canPush && (
          <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs" disabled={dismiss.isPending} onClick={() => dismiss.mutate()} data-testid={`button-quickbooks-dismiss-${order.id}`}>
            Dismiss
          </Button>
        )}
      </div>
      {message && (
        <p className={`text-xs text-muted-foreground ${detailed ? "max-w-prose" : "max-w-[220px] line-clamp-2 whitespace-normal"}`} title={message}>
          {message}
        </p>
      )}
      {detailed && canPush && order.supplierId && (status === "failed" || status === "skipped") && /not linked to a QuickBooks vendor/i.test(message ?? "") && (
        <SupplierVendorPicker supplierId={order.supplierId} context="po" disabled={sync.isPending} onLinked={() => sync.mutate()} />
      )}
    </div>
  );
}
