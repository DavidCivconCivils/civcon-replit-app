// The order's QuickBooks supplier. When the portal supplier isn't linked: pick one, and
// tick "Link to QB supplier" to keep it for future orders, or leave it unticked to use
// it for this order only. Nothing is saved until the order is saved.
import { useQuery } from "@tanstack/react-query";
import { qbApi, qbErrorMessage } from "@/lib/quickbooksApi";
import { Combobox } from "@/components/ui/combobox";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { CheckCircle2 } from "lucide-react";
import { SUPPLIER_FIELD_ID, type SupplierChoice } from "@/lib/qbLineCoding";
import type { Supplier } from "@shared/schema";

interface Props {
  supplier: Supplier | undefined;
  choice: SupplierChoice;
  onChange: (choice: SupplierChoice) => void;
  /** "purchase order" or "requisition" */
  orderWord: string;
  disabled?: boolean;
}

export default function QbSupplierChoice({ supplier, choice, onChange, orderWord, disabled }: Props) {
  const unlinked = !!supplier && !supplier.qbVendorId;
  const vendorsQ = useQuery<{ id: string; name: string }[]>({
    queryKey: ["/api/quickbooks/vendors"],
    queryFn: () => qbApi("GET", "/api/quickbooks/vendors"),
    enabled: !!supplier && (unlinked || !!choice.vendorId),
    retry: false,
  });

  if (!supplier) return null;

  const vendorName = vendorsQ.data?.find((v) => v.id === choice.vendorId)?.name ?? "the chosen supplier";

  // Linked since a one-off supplier was chosen for this order: the one-off still applies
  if (!unlinked && choice.vendorId && choice.vendorId !== supplier.qbVendorId) {
    return (
      <div id={SUPPLIER_FIELD_ID} className="grid gap-2 rounded-lg border border-warning/60 bg-warning/10 p-3 text-sm" data-testid="qb-supplier-override">
        <p>{supplier.name} is linked to QuickBooks, but this {orderWord} is set to use "{vendorName}" only.</p>
        <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={disabled} onClick={() => onChange({ ...choice, vendorId: null })}>
          Use the supplier's link
        </Button>
      </div>
    );
  }

  if (!unlinked) {
    return (
      <p id={SUPPLIER_FIELD_ID} className="flex items-center gap-1.5 rounded-lg border border-success/40 bg-success/10 p-3 text-sm" data-testid="qb-supplier-linked">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> {supplier.name} is linked to QuickBooks.
      </p>
    );
  }

  const help = !choice.vendorId
    ? `${supplier.name} isn't linked to QuickBooks. Choose the matching supplier so this order can be sent.`
    : choice.linkSupplier
      ? `When you save, ${supplier.name} is linked to "${vendorName}" and future orders use it.`
      : `"${vendorName}" is used for this ${orderWord} only. ${supplier.name} stays unlinked.`;

  return (
    <div id={SUPPLIER_FIELD_ID} className="grid gap-2 rounded-lg border border-warning/60 bg-warning/10 p-3" data-testid="qb-supplier-choice">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="grid gap-1 min-w-0">
          <span className="text-sm font-medium">QuickBooks supplier for {supplier.name}</span>
          {vendorsQ.isError ? (
            <p className="text-xs text-destructive" role="alert">{qbErrorMessage(vendorsQ.error)}</p>
          ) : (
            <Combobox
              options={(vendorsQ.data ?? []).map((v) => ({ value: v.id, label: v.name }))}
              value={choice.vendorId ?? ""}
              onChange={(v) => onChange({ ...choice, vendorId: v || null })}
              placeholder={vendorsQ.isLoading ? "Loading QuickBooks suppliers…" : "Select the supplier on QuickBooks"}
              emptyText="No matching QuickBooks supplier"
              width="w-[320px] max-w-[calc(100vw-3rem)]"
              className="h-10 !w-full rounded-lg bg-card px-3 text-sm"
              disabled={disabled || vendorsQ.isLoading}
            />
          )}
        </div>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold">
          <Checkbox
            checked={choice.linkSupplier}
            onCheckedChange={(checked) => onChange({ ...choice, linkSupplier: checked === true })}
            disabled={disabled}
            data-testid="checkbox-link-qb-supplier"
          />
          Link to QB supplier
        </label>
      </div>
      <p className="text-xs text-foreground/80">{help}</p>
      {choice.vendorId && (
        <Button type="button" variant="ghost" size="sm" className="h-7 justify-self-start px-2 text-xs" disabled={disabled} onClick={() => onChange({ ...choice, vendorId: null })}>
          Remove choice
        </Button>
      )}
    </div>
  );
}
