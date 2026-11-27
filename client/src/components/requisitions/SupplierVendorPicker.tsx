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
import { Button } from "@/components/ui/button";
import { CheckCircle2, Loader2, Plus } from "lucide-react";
import type { Supplier } from "@shared/schema";

interface Props {
  supplierId: number | null | undefined;
  /** QuickBooks supplier already chosen for this order only, while editing it */
  orderVendorId?: string | null;
  disabled?: boolean;
  /** Called after the supplier has been linked (or created) in QuickBooks */
  onLinked?: () => void;
  /** "po": shown on an already-issued PO whose QuickBooks send failed */
  context?: "approval" | "po";
}

export default function SupplierVendorPicker({ supplierId, orderVendorId, disabled, onLinked, context = "approval" }: Props) {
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
    enabled: connected && unlinked && !orderVendorId,
    retry: false,
  });

  if (!connected || !supplier) return null;

  if (unlinked && orderVendorId) {
    return (
      <p className="flex items-center gap-1 text-xs text-green-700" data-testid="qb-supplier-this-order">
        <CheckCircle2 className="h-3 w-3" /> A QuickBooks supplier is chosen for this order only.
      </p>
    );
  }

  if (!unlinked) {
    return (
      <p className="flex items-center gap-1 text-xs text-green-700" data-testid="qb-supplier-linked">
        <CheckCircle2 className="h-3 w-3" /> {supplier.name} is linked to QuickBooks.
      </p>
    );
  }

  const finish = (title: string) => {
    setJustLinked(true);
    queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
    queryClient.invalidateQueries({ queryKey: ["/api/quickbooks/vendors"] });
    toast({ title, description: `${supplier.name} is now linked to QuickBooks.` });
    onLinked?.();
  };

  const link = async (vendorId: string) => {
    setSaving(true);
    try {
      await qbApi("PUT", `/api/quickbooks/suppliers/${supplier.id}/vendor`, { vendorId });
      finish("Supplier linked");
    } catch (error) {
      toast({ title: "Couldn't link the supplier", description: qbErrorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const create = async () => {
    setSaving(true);
    try {
      await qbApi("POST", `/api/quickbooks/suppliers/${supplier.id}/create-vendor`);
      finish("Supplier created in QuickBooks");
    } catch (error) {
      toast({ title: "Couldn't create the supplier", description: qbErrorMessage(error), variant: "destructive" });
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
      {!vendorsQ.isError && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="justify-self-start"
          disabled={disabled || saving || vendorsQ.isLoading}
          onClick={create}
          data-testid="button-qb-create-vendor"
        >
          {saving ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Plus className="h-3 w-3 mr-1" />}
          Not in QuickBooks? Create "{supplier.name}"
        </Button>
      )}
      <p className="text-xs text-amber-900">
        {context === "po"
          ? "QuickBooks doesn't know this supplier yet. Pick or create it here and the PO is sent to QuickBooks straight away. It is remembered for next time."
          : "QuickBooks doesn't know this supplier yet. Pick it here so the PO is sent to QuickBooks when you raise it. It is remembered for next time."}
      </p>
    </div>
  );
}
