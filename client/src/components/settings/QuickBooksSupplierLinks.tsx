// Settings > QuickBooks: link each portal supplier to its QuickBooks supplier, one by one.
// "Auto-link clear matches" is an optional shortcut for the ones with an obvious match.
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckCircle2, Loader2, Search, Users, Wand2, X } from "lucide-react";
import type { Supplier } from "@shared/schema";

interface Vendor { id: string; name: string; email?: string | null }

const STALE_SERVER =
  "The server sent back a web page instead of data. It is most likely still running the version from before the QuickBooks update: restart or re-publish the app, then try again.";

// Calls the API and turns "got HTML instead of JSON" into a message a person can act on.
async function qbApi<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await apiRequest(method, url, body);
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
    throw new Error(STALE_SERVER);
  }
  return res.json();
}

const message = (error: unknown) => {
  if (error instanceof Error && error.message === STALE_SERVER) return STALE_SERVER;
  return formatApiError(error, "QuickBooks could not be reached.");
};

export default function QuickBooksSupplierLinks() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  // Links changed in this dialog, over the (possibly cached) supplier list. "" = unlinked.
  const [changes, setChanges] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState<number | null>(null);

  const suppliersQ = useQuery<Supplier[]>({ queryKey: ["/api/suppliers"], enabled: open });
  const vendorsQ = useQuery<Vendor[]>({
    queryKey: ["/api/quickbooks/vendors"],
    queryFn: () => qbApi<Vendor[]>("GET", "/api/quickbooks/vendors"),
    enabled: open,
    retry: false,
  });

  const vendorOptions = useMemo(
    () => (vendorsQ.data ?? []).map((v) => ({ value: v.id, label: v.name })),
    [vendorsQ.data],
  );
  const vendorName = (id: string) => vendorsQ.data?.find((v) => v.id === id)?.name ?? "";

  const currentLink = (s: Supplier) => (s.id in changes ? changes[s.id] : s.qbVendorId ?? "");

  const suppliers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (suppliersQ.data ?? [])
      .filter((s) => s.status !== "inactive")
      .filter((s) => !term || `${s.name} ${s.email ?? ""}`.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [suppliersQ.data, search]);

  const linkedCount = (suppliersQ.data ?? []).filter((s) => s.status !== "inactive" && currentLink(s)).length;
  const totalCount = (suppliersQ.data ?? []).filter((s) => s.status !== "inactive").length;

  const save = async (supplier: Supplier, vendorId: string) => {
    setSaving(supplier.id);
    try {
      await qbApi("PUT", `/api/quickbooks/suppliers/${supplier.id}/vendor`, { vendorId: vendorId || null });
      setChanges((prev) => ({ ...prev, [supplier.id]: vendorId }));
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
    } catch (error) {
      toast({ title: "Couldn't save the link", description: message(error), variant: "destructive" });
    } finally {
      setSaving(null);
    }
  };

  const autoMatch = useMutation({
    mutationFn: () => qbApi<{ linked: number }>("POST", "/api/quickbooks/vendors/auto-match"),
    onSuccess: async (data) => {
      setChanges({});
      await queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      toast({ title: "Auto-link done", description: `${data.linked} supplier${data.linked === 1 ? "" : "s"} linked. Link the rest below.` });
    },
    onError: (error) => toast({ title: "Couldn't auto-link", description: message(error), variant: "destructive" }),
  });

  const loadError = vendorsQ.isError ? message(vendorsQ.error) : suppliersQ.isError ? message(suppliersQ.error) : null;

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} data-testid="button-quickbooks-link-suppliers">
        <Users className="h-4 w-4 mr-2" />
        Link suppliers
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Link suppliers to QuickBooks</DialogTitle>
            <DialogDescription>
              Pick the matching QuickBooks supplier for each one. Each choice saves straight away.
              Purchase orders can only be sent for linked suppliers.
            </DialogDescription>
          </DialogHeader>

          {loadError ? (
            <p className="text-sm text-destructive py-4" role="alert">{loadError}</p>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search suppliers"
                    className="pl-8"
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => autoMatch.mutate()}
                  disabled={autoMatch.isPending || vendorsQ.isLoading}
                  title="Links every supplier whose name or email exactly matches one QuickBooks supplier"
                >
                  {autoMatch.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Wand2 className="h-4 w-4 mr-2" />}
                  Auto-link clear matches
                </Button>
              </div>

              <p className="text-xs text-muted-foreground">
                {suppliersQ.isLoading || vendorsQ.isLoading ? "Loading…" : `${linkedCount} of ${totalCount} suppliers linked`}
              </p>

              <div className="grid gap-2">
                {suppliers.map((s) => {
                  const linked = currentLink(s);
                  return (
                    <div key={s.id} className="grid gap-1.5 rounded-md border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{s.name}</p>
                          {s.email && <p className="text-xs text-muted-foreground truncate">{s.email}</p>}
                        </div>
                        {linked && (
                          <span className="flex items-center gap-1 text-xs text-green-700 shrink-0">
                            <CheckCircle2 className="h-3 w-3" /> Linked
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1 min-w-0">
                          <Combobox
                            options={vendorOptions}
                            value={linked}
                            onChange={(v) => v && v !== linked && save(s, v)}
                            placeholder={vendorsQ.isLoading ? "Loading QuickBooks suppliers…" : "Select the QuickBooks supplier"}
                            emptyText="No matching QuickBooks supplier"
                            width="w-[320px]"
                            className="w-full"
                            disabled={saving === s.id || vendorsQ.isLoading}
                          />
                        </div>
                        {linked && (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Unlink ${s.name}${vendorName(linked) ? ` from ${vendorName(linked)}` : ""}`}
                            title="Unlink"
                            disabled={saving === s.id}
                            onClick={() => save(s, "")}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {!suppliersQ.isLoading && suppliers.length === 0 && (
                  <p className="text-sm text-muted-foreground py-4 text-center">No suppliers match.</p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
