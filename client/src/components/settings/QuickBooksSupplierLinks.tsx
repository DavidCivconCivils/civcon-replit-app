// Settings > QuickBooks: link every portal supplier to its QuickBooks vendor in one go.
// Clear matches are linked automatically; the rest are shown for a person to pick.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { CheckCircle2, Loader2, Users } from "lucide-react";

interface Vendor { id: string; name: string }
interface ReviewRow { supplierId: number; supplierName: string; candidates: Vendor[] }
interface AutoMatchResult { linked: number; review: ReviewRow[]; vendors: Vendor[] }

export default function QuickBooksSupplierLinks() {
  const { toast } = useToast();
  const [result, setResult] = useState<AutoMatchResult | null>(null);
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState<number | null>(null);

  const matchMutation = useMutation({
    mutationFn: async (): Promise<AutoMatchResult> => (await apiRequest("POST", "/api/quickbooks/vendors/auto-match")).json(),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      setResult(data);
      setChosen({});
      if (data.review.length > 0) {
        setOpen(true);
      } else {
        toast({ title: "Suppliers linked", description: `${data.linked} supplier${data.linked === 1 ? "" : "s"} linked to QuickBooks. Nothing left to review.` });
      }
    },
    onError: (error) => {
      toast({ title: "Couldn't link suppliers", description: formatApiError(error, "QuickBooks could not be reached."), variant: "destructive" });
    },
  });

  const link = async (supplierId: number, vendorId: string | null) => {
    setSaving(supplierId);
    try {
      await apiRequest("PUT", `/api/quickbooks/suppliers/${supplierId}/vendor`, { vendorId });
      setChosen((prev) => ({ ...prev, [supplierId]: vendorId ?? "" }));
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
    } catch (error) {
      toast({ title: "Couldn't save the link", description: formatApiError(error), variant: "destructive" });
    } finally {
      setSaving(null);
    }
  };

  const remaining = result ? result.review.filter((r) => !chosen[r.supplierId]).length : 0;

  return (
    <>
      <Button
        variant="outline"
        onClick={() => matchMutation.mutate()}
        disabled={matchMutation.isPending}
        data-testid="button-quickbooks-link-suppliers"
      >
        {matchMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Users className="h-4 w-4 mr-2" />}
        Link suppliers
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Link suppliers to QuickBooks</DialogTitle>
            <DialogDescription>
              {result?.linked ?? 0} supplier{result?.linked === 1 ? " was" : "s were"} linked automatically.
              Choose the QuickBooks supplier for each of these, or leave any you don't use.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 py-2">
            {result?.review.map((row) => {
              // Likely matches first, then every other vendor.
              const candidateIds = new Set(row.candidates.map((c) => c.id));
              const options = [
                ...row.candidates.map((c) => ({ value: c.id, label: `${c.name} (suggested)` })),
                ...(result?.vendors ?? []).filter((v) => !candidateIds.has(v.id)).map((v) => ({ value: v.id, label: v.name })),
              ];
              const done = !!chosen[row.supplierId];
              return (
                <div key={row.supplierId} className="grid gap-1.5 rounded-md border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{row.supplierName}</span>
                    {done && <span className="flex items-center gap-1 text-xs text-green-700"><CheckCircle2 className="h-3 w-3" /> Linked</span>}
                  </div>
                  <Combobox
                    options={options}
                    value={chosen[row.supplierId] ?? ""}
                    onChange={(v) => v && link(row.supplierId, v)}
                    placeholder="Select the QuickBooks supplier"
                    emptyText="No matching QuickBooks supplier"
                    width="w-[300px]"
                    className="w-full"
                    disabled={saving === row.supplierId}
                  />
                </div>
              );
            })}
          </div>

          <DialogFooter className="sm:justify-between items-center">
            <span className="text-xs text-muted-foreground">
              {remaining === 0 ? "All done." : `${remaining} left. Unlinked suppliers' POs can't be sent to QuickBooks.`}
            </span>
            <Button onClick={() => setOpen(false)}>{remaining === 0 ? "Done" : "Close"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
