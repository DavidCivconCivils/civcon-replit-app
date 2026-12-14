import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useSearch } from "wouter";
import type { EmergencyPo, Project, Supplier } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { CheckCircle, Loader2 } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { formatCurrency } from "@/lib/utils";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";

interface EmergencyPurchaseOrdersProps {
  projects: Project[];
  suppliers: Supplier[];
}

// Emergency breakdown POs: your own, or everyone's with emergency.view_all (the server decides).
export default function EmergencyPurchaseOrders({ projects, suppliers }: EmergencyPurchaseOrdersProps) {
  const { toast } = useToast();
  const { can } = usePermissions();
  const viewAll = can("emergency.view_all");
  const canReconcile = viewAll && can("emergency.reconcile");
  const highlightedId = Number(new URLSearchParams(useSearch()).get("id"));
  const [awaitingOnly, setAwaitingOnly] = useState(false);

  const { data: orders = [], isLoading, isError } = useQuery<EmergencyPo[]>({
    queryKey: ["/api/emergency-pos"],
    staleTime: 0,
    refetchOnMount: "always",
  });

  const reconcile = useMutation({
    mutationFn: async (id: number) => (await apiRequest("PATCH", `/api/emergency-pos/${id}/reconcile`)).json(),
    onSuccess: (epo: EmergencyPo) => toast({ title: `${epo.epoNumber} reconciled` }),
    onError: (error: Error) =>
      toast({ title: "Reconcile failed", description: getApiErrorMessage(error, "Failed to reconcile emergency PO."), variant: "destructive" }),
    // Also on failure: someone else may have reconciled it first.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/emergency-pos"] }),
  });

  const awaitingCount = orders.filter(o => !o.reconciledInQuickbooks).length;
  const shown = viewAll && awaitingOnly ? orders.filter(o => !o.reconciledInQuickbooks) : orders;

  if (isLoading) return <LoadingCardGrid cardCount={4} />;
  if (isError) return <p className="text-destructive">Could not load emergency POs.</p>;

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <h2 className="text-xl font-bold">{viewAll ? "Emergency Purchase Orders" : "My Emergency Purchase Orders"}</h2>
        {viewAll && (
          <div className="flex gap-2">
            <Button size="sm" variant={awaitingOnly ? "outline" : "default"} onClick={() => setAwaitingOnly(false)}>
              All ({orders.length})
            </Button>
            <Button size="sm" variant={awaitingOnly ? "default" : "outline"} onClick={() => setAwaitingOnly(true)} data-testid="button-epo-awaiting">
              Awaiting reconciliation ({awaitingCount})
            </Button>
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="bg-card rounded-lg shadow p-8 text-center text-muted-foreground">No emergency POs to show.</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {shown.map(order => {
            const supplier = suppliers.find(s => s.id === order.supplierId);
            const project = projects.find(p => p.id === order.projectId);
            const reconciling = reconcile.isPending && reconcile.variables === order.id;
            return (
              <div
                key={order.id}
                className={`bg-card rounded-lg shadow p-4 flex flex-col gap-2 ${order.id === highlightedId ? "ring-2 ring-primary" : ""}`}
                data-testid={`card-epo-${order.id}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono font-medium">{order.epoNumber}</p>
                    <p className="text-sm text-muted-foreground">
                      {supplier?.name || "Unknown Supplier"} · {project?.name || "Unknown Project"}
                    </p>
                  </div>
                  <span className="font-medium">{formatCurrency(Number(order.estimatedCost))}</span>
                </div>
                <p className="text-sm font-medium">{order.plantAsset}</p>
                <p className="text-sm whitespace-pre-wrap">{order.breakdownDescription}</p>
                <p className="text-xs text-muted-foreground">
                  {order.createdByName || "Unknown"}
                  {order.createdAt && ` · ${new Date(order.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-auto pt-1">
                  {order.supplierEmailSent ? (
                    <Badge variant="outline">Supplier emailed</Badge>
                  ) : (
                    <Badge variant="destructive">
                      No email confirmed - phone supplier{supplier?.phone ? ` (${supplier.phone})` : ""}
                    </Badge>
                  )}
                  {order.reconciledInQuickbooks ? (
                    <Badge variant="secondary">
                      Reconciled{order.reconciledByName ? ` by ${order.reconciledByName}` : ""}
                    </Badge>
                  ) : (
                    <>
                      <Badge variant="outline">Awaiting reconciliation</Badge>
                      {canReconcile && (
                        <Button size="sm" className="ml-auto" disabled={reconcile.isPending} onClick={() => reconcile.mutate(order.id)} data-testid={`button-reconcile-epo-${order.id}`}>
                          {reconciling ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <CheckCircle className="h-4 w-4 mr-1" />}
                          Reconcile
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
