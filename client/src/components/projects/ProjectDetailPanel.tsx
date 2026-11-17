import { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Project } from "@shared/schema";
import { usePermissions } from "@/hooks/usePermissions";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/utils";
import { ArrowLeft, Edit, FileText } from "lucide-react";
import { ProjectDeliveryManager } from "./ProjectDeliveryManager";
import { ProjectOrderFeed } from "./ProjectOrderFeed";
import { ProjectPreferredSuppliers } from "./ProjectPreferredSuppliers";
import { ProjectStatusBadge, formatProjectDate } from "./projectUtils";
import { usePendingRequisitions, useTotalRequisitions } from "./useProjectCounts";

interface ProjectDetailPanelProps {
  project: Project;
  /** Shown below the lg breakpoint, where the list and detail are separate screens. */
  onBack: () => void;
  onEdit?: (project: Project) => void;
}

function Kpi({ label, value, sub }: { label: string; value: string | number; sub: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3 sm:p-4">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 break-words text-lg font-bold leading-tight tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}

export default function ProjectDetailPanel({ project, onBack, onEdit }: ProjectDetailPanelProps) {
  const { can } = usePermissions();
  const canManageSuppliers = can("projects.manage_suppliers");

  const { data: purchaseOrders = [] } = useQuery<any[], Error, any[]>({
    queryKey: ["/api/purchase-orders"],
    select: (data) => data.filter((po) => po.project?.id === project.id),
  });
  const { data: totalRequisitions = 0 } = useTotalRequisitions(project.id);
  const { data: pending = 0 } = usePendingRequisitions(project.id);

  const activeOrders = purchaseOrders.filter((po) => po.status !== "cancelled");
  const totalValue = activeOrders.reduce((sum, po) => sum + (parseFloat(po.totalAmount || "0") || 0), 0);
  const programme = `Started ${formatProjectDate(project.startDate)}${
    project.endDate ? ` · Ends ${formatProjectDate(project.endDate)}` : ""
  }`;

  return (
    <div className="min-w-0 space-y-4">
      <section className="glass-panel min-w-0 p-4 sm:p-6">
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground lg:hidden"
        >
          <ArrowLeft className="h-4 w-4" />
          All projects
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-60">
            <div className="flex min-w-0 items-start gap-2">
              <ProjectStatusBadge status={project.status} />
              <span className="min-w-0 break-all pt-0.5 font-mono text-xs leading-snug text-muted-foreground">
                {project.contractNumber}
                {project.qbprojref ? ` · QB ${project.qbprojref}` : ""}
              </span>
            </div>
            <h2 className="mt-2 break-words text-xl font-bold tracking-tight sm:text-2xl">{project.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{programme}</p>
          </div>

          <div className="flex w-full gap-2 sm:w-auto">
            {onEdit && (
              <Button
                variant="outline"
                className="shrink-0 px-3 sm:px-4"
                aria-label="Edit project"
                onClick={() => onEdit(project)}
              >
                <Edit className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Edit</span>
              </Button>
            )}
            <Button asChild className="min-w-0 flex-1 whitespace-nowrap sm:flex-none">
              <Link href={`/requisitions?projectId=${project.id}&status=pending`}>
                <FileText className="mr-2 h-4 w-4 shrink-0" />
                Requisitions
                {pending > 0 && (
                  <span className="ml-2 flex shrink-0 h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold leading-none tabular-nums text-destructive-foreground">
                    {pending}
                  </span>
                )}
              </Link>
            </Button>
          </div>
        </div>

        <div className="kpi-wrap mt-5">
          <div className="kpi-grid">
            <Kpi label="Total value" value={formatCurrency(totalValue)} sub="Excl. cancelled" />
            <Kpi
              label="Requisitions"
              value={totalRequisitions}
              sub={pending > 0 ? `${pending} pending` : "None pending"}
            />
            <Kpi label="Purchase orders" value={purchaseOrders.length} sub={`${activeOrders.length} not cancelled`} />
            <Kpi
              label="Site contact"
              value={project.siteContactName || "Not set"}
              sub={project.siteContactPhone || "No phone"}
            />
          </div>
        </div>
      </section>

      <Tabs defaultValue="overview" className="min-w-0">
        <TabsList className="grid h-auto w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
          <TabsTrigger value="delivery">Delivery</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <ProjectOrderFeed
              projectId={project.id}
              purchaseOrders={purchaseOrders}
              title="Recent purchase orders"
              limit={5}
            />
            <section className="glass-panel min-w-0 p-4 sm:p-5">
              <h2 className="mb-4 text-base font-semibold">Project details</h2>
              <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-3 text-sm">
                <Fact label="Contract">
                  <span className="font-mono">{project.contractNumber}</span>
                </Fact>
                <Fact label="Start date">{formatProjectDate(project.startDate)}</Fact>
                <Fact label="End date">{formatProjectDate(project.endDate)}</Fact>
                <Fact label="Address">{project.address || "Not set"}</Fact>
                <Fact label="What3Words">
                  {project.what3words ? <span className="font-mono">{project.what3words}</span> : "Not set"}
                </Fact>
                <Fact label="QuickBooks">{project.qbprojref || "Not set"}</Fact>
              </dl>
            </section>
          </div>
        </TabsContent>

        <TabsContent value="orders" className="mt-4">
          <ProjectOrderFeed projectId={project.id} purchaseOrders={purchaseOrders} title="Purchase orders" limit={25} />
        </TabsContent>

        <TabsContent value="suppliers" className="mt-4">
          <section className="glass-panel min-w-0 p-4 sm:p-5">
            <ProjectPreferredSuppliers projectId={project.id} canEdit={canManageSuppliers} />
          </section>
        </TabsContent>

        <TabsContent value="delivery" className="mt-4">
          <section className="glass-panel min-w-0 p-4 sm:p-5">
            <ProjectDeliveryManager projectId={project.id} />
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
