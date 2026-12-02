// The PO's supplier while editing: pick a different one, and see who it is.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { SUPPLIER_FIELD_ID } from "@/lib/qbLineCoding";
import type { Supplier } from "@shared/schema";

interface Props {
  supplierId: number | null | undefined;
  onChange: (supplierId: number) => void;
  /** Subcontractor orders have no supplier to choose */
  locked?: boolean;
  disabled?: boolean;
  /** Shown when the order has none (the QuickBooks checklist jumps here) */
  missing?: boolean;
  /** Shown for a subcontractor order */
  fallbackName?: string;
}

const DETAILS = [
  ["Contact Person", "contactPerson"],
  ["Email", "email"],
  ["Phone", "phone"],
] as const;

export default function PurchaseOrderSupplierCard({ supplierId, onChange, locked, disabled, missing, fallbackName }: Props) {
  const { data: suppliers = [], isLoading } = useQuery<Supplier[]>({ queryKey: ["/api/suppliers"] });
  const options = useMemo(
    () => [...suppliers].sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ value: String(s.id), label: s.name })),
    [suppliers],
  );
  const supplier = suppliers.find((s) => s.id === supplierId);

  return (
    <Card id={missing ? SUPPLIER_FIELD_ID : undefined} className={missing ? "border-warning/60" : undefined}>
      <CardHeader>
        <CardTitle>Supplier Information</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="grid gap-1">
          <Label className="text-sm font-medium">Supplier Name</Label>
          {locked ? (
            <p className="text-sm text-muted-foreground">{supplier?.name ?? fallbackName ?? "—"}</p>
          ) : (
            <Combobox
              options={options}
              value={supplierId ? String(supplierId) : ""}
              onChange={(v) => v && onChange(Number(v))}
              placeholder={isLoading ? "Loading suppliers…" : "Select supplier"}
              emptyText="No matching supplier"
              width="w-[320px] max-w-[calc(100vw-3rem)]"
              className="!w-full"
              disabled={disabled || isLoading}
            />
          )}
        </div>
        {supplier && DETAILS.map(([label, key]) => (
          <div key={key}>
            <Label className="text-sm font-medium">{label}</Label>
            <p className="text-sm text-muted-foreground">{supplier[key]}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
