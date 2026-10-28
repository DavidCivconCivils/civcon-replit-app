import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Requisition, Project, Supplier } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LoadingTableRows } from "@/components/ui/loading-skeletons";
import { apiRequest } from "@/lib/queryClient";
import RequisitionApprovalDialog from "@/components/requisitions/RequisitionApprovalDialog";
import { formatCurrency, formatDate } from "@/lib/utils";
import { CheckCircle } from "lucide-react";

interface ReadyForPoRequisitionsProps {
  projects: Project[];
  suppliers: Supplier[];
}

// Requisitions the Financial Controller has approved, waiting for Finance to raise the PO.
export default function ReadyForPoRequisitions({ projects, suppliers }: ReadyForPoRequisitionsProps) {
  const [raisingId, setRaisingId] = useState<number | null>(null);
  // Under the '/api/requisitions' key so approvals and new POs refresh this list.
  const { data, isLoading } = useQuery<{ requisitions: Requisition[] }>({
    queryKey: ['/api/requisitions', 'ready-for-po'],
    queryFn: async () => {
      const response = await apiRequest('GET', '/api/requisitions?status=financial_controller_approved&pageSize=200');
      return response.json();
    },
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
  });
  const ready = data?.requisitions ?? [];
  const projectName = (id: number) => projects.find((p) => p.id === id)?.name ?? `Project ${id}`;
  const supplierName = (id: number | null) => (id ? suppliers.find((s) => s.id === id)?.name : undefined) ?? '—';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Approved by Financial Controller — Ready to Raise PO</h2>
        <p className="text-sm text-muted-foreground">
          Read the Financial Controller's allocation note, then raise the PO with its number. Use "Raise &amp; send to supplier" to email it too.
        </p>
      </div>

      {isLoading ? (
        <div className="bg-card rounded-lg shadow p-4">
          <LoadingTableRows rowCount={5} columnCount={6} />
        </div>
      ) : ready.length > 0 ? (
        <div className="bg-card rounded-lg shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Requisition #</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>FC note</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ready.map((req) => (
                <TableRow key={req.id} data-testid={`row-ready-for-po-${req.id}`}>
                  <TableCell className="font-medium">{req.requisitionNumber}</TableCell>
                  <TableCell>{projectName(req.projectId)}</TableCell>
                  <TableCell>{supplierName(req.supplierId)}</TableCell>
                  <TableCell>{formatDate(req.requestDate)}</TableCell>
                  <TableCell>{formatCurrency(Number(req.totalAmount))}</TableCell>
                  <TableCell className="max-w-xs whitespace-pre-wrap text-sm text-muted-foreground">
                    {req.financialControllerNote || '—'}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" onClick={() => setRaisingId(req.id)} data-testid={`button-raise-po-${req.id}`}>
                      <CheckCircle className="h-4 w-4 mr-1" />
                      Raise PO
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="text-center py-8 border rounded-md bg-card shadow">
          <p className="text-muted-foreground">No requisitions ready for PO. Items appear here once the Financial Controller has approved them.</p>
        </div>
      )}

      <RequisitionApprovalDialog
        requisitionId={raisingId}
        isOpen={raisingId !== null}
        onClose={() => setRaisingId(null)}
      />
    </div>
  );
}
