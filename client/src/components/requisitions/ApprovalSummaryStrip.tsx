// One row of facts about the requisition being reviewed, shown above every approval stage.
import { useQuery } from "@tanstack/react-query";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Project, Requisition, Supplier } from "@shared/schema";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-baseline gap-1.5 rounded-lg bg-muted px-2.5 py-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words font-semibold text-foreground">{children}</span>
    </span>
  );
}

export default function ApprovalSummaryStrip({ requisition }: { requisition: Requisition }) {
  const { data: projects = [] } = useQuery<Project[]>({ queryKey: ["/api/projects"], staleTime: 15 * 60 * 1000 });
  const { data: suppliers = [] } = useQuery<Supplier[]>({ queryKey: ["/api/suppliers"], staleTime: 15 * 60 * 1000 });
  const project = projects.find((p) => p.id === requisition.projectId)?.name ?? `Project ${requisition.projectId}`;
  const supplier = requisition.supplierId
    ? suppliers.find((s) => s.id === requisition.supplierId)?.name ?? `Supplier ${requisition.supplierId}`
    : "Subcontractor";

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="approval-summary">
      <span className="rounded-lg bg-primary/10 px-2.5 py-1 font-mono text-xs font-semibold text-primary">{requisition.requisitionNumber}</span>
      <Fact label="Project">{project}</Fact>
      <Fact label="Supplier">{supplier}</Fact>
      {requisition.requestedByName && <Fact label="By">{requisition.requestedByName}</Fact>}
      <Fact label="Requested">{formatDate(requisition.requestDate)}</Fact>
      {requisition.contractsApprovedByName && (
        <Fact label="Contracts">
          {requisition.contractsApprovedByName}
          {requisition.contractsApprovedAt ? `, ${formatDate(requisition.contractsApprovedAt)}` : ""}
        </Fact>
      )}
      <span className="ml-auto text-sm text-muted-foreground">
        Total <span className="text-lg font-bold tabular-nums text-foreground">{formatCurrency(Number(requisition.totalAmount))}</span>
      </span>
    </div>
  );
}
