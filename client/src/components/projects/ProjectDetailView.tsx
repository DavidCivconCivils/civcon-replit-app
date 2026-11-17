import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Project, Supplier, ProjectPreferredSuppliers } from "@shared/schema";
import { usePermissions } from "@/hooks/usePermissions";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";
import { parseDateOnly } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ProjectDeliveryManager } from "./ProjectDeliveryManager";
import { ProjectDetailHero } from "./ProjectDetailHero";
import { ProjectOrderFeed } from "./ProjectOrderFeed";
import { ProjectSidePanel } from "./ProjectSidePanel";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Check, X, MapPin } from "lucide-react";
import { format } from "date-fns";

interface ProjectDetailViewProps {
  project: Project;
  onBack: () => void;
  onEdit?: (project: Project) => void;
}

export default function ProjectDetailView({ project, onBack, onEdit }: ProjectDetailViewProps) {
  const { toast } = useToast();
  const { can } = usePermissions();
  const queryClient = useQueryClient();

  const canEditMasterData = can("projects.manage_suppliers");

  // Get project preferred suppliers
  const { data: preferredSuppliers = [] } = useQuery<(ProjectPreferredSuppliers & { supplier: Supplier })[]>({
    queryKey: [`/api/projects/${project.id}/preferred-suppliers`],
  });

  // Get purchase orders for this project
  const { data: purchaseOrders = [] } = useQuery<any[], Error, any[]>({
    queryKey: ['/api/purchase-orders'],
    select: (data) => data.filter(po => po.project?.id === project.id),
  });

  // Requisition count for this project from the paginated endpoint
  const { data: totalRequisitions = 0 } = useQuery<number>({
    queryKey: ['/api/requisitions', 'project-count', project.id],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/requisitions?projectId=${project.id}&pageSize=1`);
      const data = await res.json();
      return data?.totalCount ?? 0;
    },
  });

  const updatePreferredSupplierMutation = useMutation({
    mutationFn: async (data: { id: number; isEnabled: boolean }) => {
      return await apiRequest("PUT", `/api/projects/preferred-suppliers/${data.id}`, { isEnabled: data.isEnabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${project.id}/preferred-suppliers`] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to update preferred supplier"),
        variant: "destructive",
      });
    },
  });

  const handleToggleSupplier = (id: number, isEnabled: boolean) => {
    updatePreferredSupplierMutation.mutate({
      id,
      isEnabled: !isEnabled,
    });
  };

  const bulkUpdateMutation = useMutation({
    mutationFn: async (data: { updates: { id: number; isEnabled: boolean }[] }) => {
      // Process all updates in parallel
      const promises = data.updates.map(update =>
        apiRequest("PUT", `/api/projects/preferred-suppliers/${update.id}`, { isEnabled: update.isEnabled })
      );
      return await Promise.all(promises);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${project.id}/preferred-suppliers`] });
      toast({
        title: "Success",
        description: "All suppliers updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to update suppliers"),
        variant: "destructive",
      });
    },
  });

  const handleEnableAll = () => {
    const updates = preferredSuppliers
      .filter(ps => !ps.isEnabled)
      .map(ps => ({ id: ps.id, isEnabled: true }));

    if (updates.length > 0) {
      bulkUpdateMutation.mutate({ updates });
    }
  };

  const handleDisableAll = () => {
    const updates = preferredSuppliers
      .filter(ps => ps.isEnabled)
      .map(ps => ({ id: ps.id, isEnabled: false }));

    if (updates.length > 0) {
      bulkUpdateMutation.mutate({ updates });
    }
  };

  const activePurchaseOrders = purchaseOrders.filter(po => po.status !== 'cancelled');
  const totalProjectValue = activePurchaseOrders.reduce((sum, po) => sum + (parseFloat(po.totalAmount || "0") || 0), 0);
  const formatDay = (value: string | null | undefined) => {
    const date = parseDateOnly(value);
    return date ? format(date, 'PPP') : 'Not set';
  };
  const supplierToggleBusy = bulkUpdateMutation.isPending || updatePreferredSupplierMutation.isPending;
  const enabledSupplierCount = preferredSuppliers.filter(ps => ps.isEnabled).length;

  return (
    <div className="space-y-4">
      <ProjectDetailHero
        project={project}
        totalValue={totalProjectValue}
        requisitions={totalRequisitions}
        purchaseOrders={purchaseOrders.length}
        onBack={onBack}
        onEdit={onEdit}
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)_minmax(0,300px)]">
        {/* Left: details + deliveries */}
        <div className="space-y-4 lg:order-1">
          <ProjectSidePanel title="Project details">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Contract number</dt>
                <dd className="font-mono">{project.contractNumber}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Start date</dt>
                <dd>{formatDay(project.startDate)}</dd>
              </div>
              {project.endDate && (
                <div>
                  <dt className="text-xs text-muted-foreground">End date</dt>
                  <dd>{formatDay(project.endDate)}</dd>
                </div>
              )}
              {project.address && (
                <div>
                  <dt className="text-xs text-muted-foreground">Address</dt>
                  <dd className="flex items-start gap-1.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    {project.address}
                  </dd>
                </div>
              )}
              {project.what3words && (
                <div>
                  <dt className="text-xs text-muted-foreground">What3Words</dt>
                  <dd className="font-mono">{project.what3words}</dd>
                </div>
              )}
            </dl>
          </ProjectSidePanel>

          <ProjectSidePanel title="Delivery addresses">
            <ProjectDeliveryManager projectId={project.id} />
          </ProjectSidePanel>
        </div>

        {/* Centre: order activity (first on mobile) */}
        <div className="order-first lg:order-2">
          <ProjectOrderFeed projectId={project.id} purchaseOrders={purchaseOrders} />
        </div>

        {/* Right: preferred suppliers */}
        <div className="lg:order-3">
          <ProjectSidePanel
            title="Preferred suppliers"
            meta={preferredSuppliers.length ? `${enabledSupplierCount} of ${preferredSuppliers.length}` : undefined}
          >
            {canEditMasterData && preferredSuppliers.length > 0 && (
              <div className="mb-3 flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleEnableAll} disabled={supplierToggleBusy}>
                  Enable All
                </Button>
                <Button variant="outline" size="sm" onClick={handleDisableAll} disabled={supplierToggleBusy}>
                  Disable All
                </Button>
              </div>
            )}
            {preferredSuppliers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No preferred suppliers configured</p>
            ) : (
              <div className="space-y-2">
                {preferredSuppliers.map((ps) => (
                  <button
                    type="button"
                    key={ps.id}
                    role="switch"
                    aria-checked={ps.isEnabled}
                    aria-label={`${ps.supplier.name} preferred supplier`}
                    disabled={!canEditMasterData || supplierToggleBusy}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-colors disabled:cursor-default ${
                      ps.isEnabled ? 'badge-soft-success' : 'badge-soft-neutral opacity-70'
                    } ${supplierToggleBusy ? 'opacity-50' : ''} ${canEditMasterData ? 'cursor-pointer hover:brightness-95' : ''}`}
                    onClick={() => handleToggleSupplier(ps.id, ps.isEnabled)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{ps.supplier.name}</p>
                      <p className="truncate text-xs opacity-80">{ps.supplier.email}</p>
                    </div>
                    <div className="ml-2 flex items-center gap-1 text-xs font-medium">
                      {ps.isEnabled ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                      {ps.isEnabled ? 'Enabled' : 'Disabled'}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </ProjectSidePanel>
        </div>
      </div>
    </div>
  );
}
