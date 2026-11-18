// Shows whether an issued PO reached QuickBooks, with a Retry / Send button for finance.
// In lists only "sent" and "failed" are worth a badge; older POs that were never sent stay quiet.
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import SupplierVendorPicker from "@/components/requisitions/SupplierVendorPicker";
import { CheckCircle2, AlertTriangle, Loader2, RefreshCw } from "lucide-react";

interface Props {
  order: { id: number; supplierId?: number | null; status?: string | null; qbSyncStatus?: string | null; qbSyncError?: string | null };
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

  if (order.status === "cancelled" || order.status === "pending") return null;
  if (!detailed && status !== "sent" && status !== "failed") return null;

  const canPush = can("quickbooks.push");
  const retry = canPush && status !== "sent" && (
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

  const badge =
    status === "sent" ? (
      <Badge className="badge-soft-success gap-1"><CheckCircle2 className="h-3 w-3" /> In QuickBooks</Badge>
    ) : status === "failed" ? (
      <Badge className="badge-soft-danger gap-1"><AlertTriangle className="h-3 w-3" /> QuickBooks failed</Badge>
    ) : status === "skipped" ? (
      <Badge variant="outline" className="gap-1 text-muted-foreground">Not sent to QuickBooks</Badge>
    ) : (
      <Badge variant="outline" className="gap-1 text-muted-foreground">Not in QuickBooks</Badge>
    );

  const message = status === "failed" || status === "skipped" ? order.qbSyncError : null;

  return (
    <div className="inline-flex flex-col items-start gap-1" onClick={(e) => e.stopPropagation()}>
      <div className="inline-flex items-center gap-2 flex-wrap">
        {message && !detailed ? (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild><span>{badge}</span></TooltipTrigger>
              <TooltipContent className="max-w-xs">{message}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : badge}
        {detailed && retry}
      </div>
      {detailed && message && <p className="text-xs text-muted-foreground max-w-prose">{message}</p>}
      {detailed && canPush && order.supplierId && (status === "failed" || status === "skipped") && /not linked to a QuickBooks vendor/i.test(message ?? "") && (
        <SupplierVendorPicker supplierId={order.supplierId} context="po" disabled={sync.isPending} onLinked={() => sync.mutate()} />
      )}
    </div>
  );
}
