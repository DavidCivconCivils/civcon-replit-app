import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Supplier, ProjectPreferredSuppliers as PreferredSupplierRow } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";
import { cn } from "@/lib/utils";
import { Check, X } from "lucide-react";

interface ProjectPreferredSuppliersProps {
  projectId: number;
  canEdit: boolean;
}

type Row = PreferredSupplierRow & { supplier: Supplier };

export function ProjectPreferredSuppliers({ projectId, canEdit }: ProjectPreferredSuppliersProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const queryKey = [`/api/projects/${projectId}/preferred-suppliers`];

  const { data: suppliers = [] } = useQuery<Row[]>({ queryKey });

  const toggleMutation = useMutation({
    mutationFn: (data: { id: number; isEnabled: boolean }) =>
      apiRequest("PUT", `/api/projects/preferred-suppliers/${data.id}`, { isEnabled: data.isEnabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: (error: any) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to update preferred supplier"),
        variant: "destructive",
      });
    },
  });

  const bulkMutation = useMutation({
    mutationFn: (updates: { id: number; isEnabled: boolean }[]) =>
      Promise.all(updates.map((u) => apiRequest("PUT", `/api/projects/preferred-suppliers/${u.id}`, { isEnabled: u.isEnabled }))),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast({ title: "Success", description: "All suppliers updated successfully" });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to update suppliers"),
        variant: "destructive",
      });
    },
  });

  const setAll = (isEnabled: boolean) => {
    const updates = suppliers.filter((s) => s.isEnabled !== isEnabled).map((s) => ({ id: s.id, isEnabled }));
    if (updates.length > 0) bulkMutation.mutate(updates);
  };

  const busy = bulkMutation.isPending || toggleMutation.isPending;
  const enabledCount = suppliers.filter((s) => s.isEnabled).length;

  return (
    <div className="min-w-0">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="min-w-0 text-base font-semibold">
          Preferred suppliers
          {suppliers.length > 0 && (
            <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">
              {enabledCount} of {suppliers.length}
            </span>
          )}
        </h2>
        {canEdit && suppliers.length > 0 && (
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={() => setAll(true)} disabled={busy}>
              Enable All
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAll(false)} disabled={busy}>
              Disable All
            </Button>
          </div>
        )}
      </div>

      {suppliers.length === 0 ? (
        <p className="text-sm text-muted-foreground">No preferred suppliers configured</p>
      ) : (
        <div className="grid gap-2 md:grid-cols-2">
          {suppliers.map((ps) => (
            <button
              type="button"
              key={ps.id}
              role="switch"
              aria-checked={ps.isEnabled}
              aria-label={`${ps.supplier.name} preferred supplier`}
              disabled={!canEdit || busy}
              onClick={() => toggleMutation.mutate({ id: ps.id, isEnabled: !ps.isEnabled })}
              className={cn(
                "flex w-full min-w-0 items-center justify-between gap-3 rounded-xl p-3 text-left transition-colors disabled:cursor-default",
                ps.isEnabled ? "badge-soft-success" : "badge-soft-neutral opacity-70",
                busy && "opacity-50",
                canEdit && "cursor-pointer hover:brightness-95",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{ps.supplier.name}</span>
                <span className="block truncate text-xs opacity-80">{ps.supplier.email}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-medium">
                {ps.isEnabled ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                {ps.isEnabled ? "Enabled" : "Disabled"}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
