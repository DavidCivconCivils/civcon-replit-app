import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Project, Supplier } from "@shared/schema";
import type { ReadyForPoPage, ReadyForPoRow } from "@shared/readyForPo";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LoadingTableRows } from "@/components/ui/loading-skeletons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest, formatApiError } from "@/lib/queryClient";
import RequisitionApprovalDialog from "@/components/requisitions/RequisitionApprovalDialog";
import { AgeBadge } from "@/components/outstanding/AgeBadge";
import { NeededByBadge } from "@/components/outstanding/NeededByBadge";
import { useCompanies } from "@/hooks/useCompanies";
import { useAuth } from "@/hooks/useAuth";
import { readScope, rememberScope, type ReadyForPoScope } from "./readyForPoScope";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import { CheckCircle } from "lucide-react";

interface ReadyForPoRequisitionsProps {
  // Names now come with each row, as rows can belong to other companies.
  projects?: Project[];
  suppliers?: Supplier[];
}

/** ?raise=<id> reopens the dialog after switching to the requisition's company. */
function raiseFromUrl(): number | null {
  const id = Number(new URLSearchParams(window.location.search).get("raise"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Requisitions the Financial Controller has approved, waiting for Finance to raise the PO.
export default function ReadyForPoRequisitions(_props: ReadyForPoRequisitionsProps) {
  const [raisingId, setRaisingId] = useState<number | null>(raiseFromUrl);
  const [chosenScope, setScope] = useState<ReadyForPoScope | null>(null);
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const { companies, activeCompanyId, openInCompany, isSwitching, isLoading: isLoadingCompanies } = useCompanies();
  const { toast } = useToast();
  const scope = companies.length > 1 ? chosenScope ?? readScope(user?.id) : "current";
  const showCompany = scope === "all" && companies.length > 1;

  // Once used, so a refresh doesn't reopen the dialog.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("raise")) return;
    url.searchParams.delete("raise");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }, []);

  // Under the '/api/requisitions' key so approvals and new POs refresh this list.
  const { data, isLoading, isError } = useQuery<ReadyForPoPage>({
    queryKey: ['/api/requisitions', 'ready-for-po', scope, page],
    queryFn: async () => {
      const response = await apiRequest('GET', `/api/requisitions/ready-for-po?scope=${scope}&page=${page}`);
      return response.json();
    },
    enabled: !isLoadingCompanies,
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
  });
  const ready = data?.requisitions ?? [];
  const total = data?.totalCount ?? 0;
  const pageCount = data ? Math.max(1, Math.ceil(total / data.pageSize)) : 1;
  const first = data ? (data.page - 1) * data.pageSize + 1 : 0;

  // Raising the last item on a later page leaves it empty.
  useEffect(() => {
    if (data && page > pageCount) setPage(pageCount);
  }, [data, page, pageCount]);

  // The dialog works in the active company, so another company's item switches first.
  const raise = (row: ReadyForPoRow) => {
    if (row.companyId === activeCompanyId) return setRaisingId(row.id);
    openInCompany(row.companyId, `/orders?tab=ready-for-po&raise=${row.id}`, {
      onError: (err: Error) => toast({ title: "Couldn't switch company", description: formatApiError(err), variant: "destructive" }),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Approved by Financial Controller — Ready to Raise PO</h2>
          <p className="text-sm text-muted-foreground">
            Soonest needed first. Read the Financial Controller's allocation note, then raise the PO with its number. Use "Raise &amp; send to supplier" to email it too.
          </p>
        </div>
        {companies.length > 1 && (
          <Select value={scope} onValueChange={(value) => { setScope(value as ReadyForPoScope); rememberScope(user?.id, value as ReadyForPoScope); setPage(1); }}>
            <SelectTrigger className="h-10 sm:w-56" aria-label="Companies shown"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All my companies</SelectItem>
              <SelectItem value="current">{companies.find((c) => c.id === activeCompanyId)?.name ?? "This company"}</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>

      {isLoading || isLoadingCompanies ? (
        <div className="bg-card rounded-lg shadow p-4">
          <LoadingTableRows rowCount={5} columnCount={6} />
        </div>
      ) : isError && !data ? (
        <div className="text-center py-8 border rounded-md bg-card shadow">
          <p className="text-destructive">Couldn't load the requisitions ready for PO. Please try again.</p>
        </div>
      ) : ready.length > 0 ? (
        <div className="bg-card rounded-lg shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Requisition #</TableHead>
                {showCompany && <TableHead>Company</TableHead>}
                <TableHead>Needed by</TableHead>
                <TableHead>Waiting</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>FC note</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ready.map((req) => (
                <TableRow key={req.id} data-testid={`row-ready-for-po-${req.id}`}>
                  <TableCell className="font-medium whitespace-nowrap">
                    {req.requisitionNumber}
                    {req.requestDate && <div className="text-xs font-normal text-muted-foreground">{formatDate(req.requestDate)}</div>}
                  </TableCell>
                  {showCompany && <TableCell>{req.companyName}</TableCell>}
                  <TableCell><NeededByBadge deliveryDate={req.deliveryDate} /></TableCell>
                  <TableCell><AgeBadge since={req.since} /></TableCell>
                  <TableCell>{req.projectName ?? '—'}</TableCell>
                  <TableCell>{req.supplierName ?? '—'}</TableCell>
                  <TableCell>{formatCurrency(Number(req.totalAmount))}</TableCell>
                  <TableCell className="max-w-xs whitespace-pre-wrap text-sm text-muted-foreground">
                    {req.financialControllerNote || '—'}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" disabled={isSwitching} onClick={() => raise(req)} data-testid={`button-raise-po-${req.id}`}>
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

      {ready.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span data-testid="text-ready-for-po-total">Showing {first}–{first + ready.length - 1} of {total}</span>
          {pageCount > 1 && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span>Page {page} of {pageCount}</span>
              <Button variant="outline" size="sm" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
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
