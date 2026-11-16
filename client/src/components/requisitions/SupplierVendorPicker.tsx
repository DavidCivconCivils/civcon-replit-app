// Finance step ("awaiting finance"): if QuickBooks doesn't know this supplier yet, pick the
// matching QuickBooks supplier right here, so the PO can be sent when it is raised.
// Renders nothing when QuickBooks isn't connected, the supplier is already linked, or the
// order is for a subcontractor (no supplier).
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { qbApi, qbErrorMessage } from "@/lib/quickbooksApi";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { CheckCircle2 } from "lucide-react";
import type { Supplier } from "@shared/schema";

interface Props {
  supplierId: number | null | undefined;
  disabled?: boolean;
}

export default function SupplierVendorPicker({ supplierId, disabled }: Props) {
  const { toast } = useToast();
  const [justLinked, setJustLinked] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: status } = useQuery<{ connected: boolean }>({ queryKey: ["/api/quickbooks/status"] });
  const connected = status?.connected === true;

  const { data: suppliers } = useQuery<Supplier[]>({ queryKey: ["/api/suppliers"], enabled: connected && !!supplierId });
  const supplier = suppliers?.find((s) => s.id === supplierId);
  const unlinked = !!supplier && !supplier.qbVendorId && !justLinked;

  const vendorsQ = useQuery<{ id: string; name: string }[]>({
    queryKey: ["/api/quickbooks/vendors"],
    queryFn: () => qbApi("GET", "/api/quickbooks/vendors"),
    enabled: connected && unlinked,
    retry: false,
  });

  if (!connected || !supplier) return null;

  if (!unlinked) {
    return (
      <p className="flex items-center gap-1 text-xs text-green-700" data-testid="qb-supplier-linked">
        <CheckCircle2 className="h-3 w-3" /> {supplier.name} is linked to QuickBooks.
      </p>
    );
  }

  const link = async (vendorId: string) => {
    setSaving(true);
    try {
      await qbApi("PUT", `/api/quickbooks/suppliers/${supplier.id}/vendor`, { vendorId });
      setJustLinked(true);
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      toast({ title: "Supplier linked", description: `${supplier.name} is now linked to QuickBooks.` });
    } catch (error) {
      toast({ title: "Couldn't link the supplier", description: qbErrorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-2 rounded-md border border-amber-300 bg-amber-50 p-3" data-testid="qb-supplier-picker">
      <Label>QuickBooks supplier for {supplier.name}</Label>
      {vendorsQ.isError ? (
        <p className="text-xs text-destructive" role="alert">{qbErrorMessage(vendorsQ.error)}</p>
      ) : (
        <Combobox
          options={(vendorsQ.data ?? []).map((v) => ({ value: v.id, label: v.name }))}
          value=""
          onChange={(v) => v && link(v)}
          placeholder={vendorsQ.isLoading ? "Loading QuickBooks suppliers…" : "Select the supplier in QuickBooks"}
          emptyText="No matching QuickBooks supplier"
          width="w-[320px]"
          className="w-full"
          disabled={disabled || saving || vendorsQ.isLoading}
        />
      )}
      <p className="text-xs text-amber-900">
        QuickBooks doesn't know this supplier yet. Pick it here so the PO is sent to QuickBooks when you raise it. It is remembered for next time.
      </p>
    </div>
  );
}
