// Requisition lines while editing with QuickBooks on: one card per line with its coding,
// at every screen size.
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2 } from "lucide-react";
import QbLineCodingFields from "@/components/quickbooks/QbLineCodingFields";
import type { QbOrderCoding } from "@/hooks/useQbOrderCoding";
import { copyableCoding, type LineCoding } from "@/lib/qbLineCoding";
import type { useQbLineSuggestions } from "@/hooks/useQbLineSuggestions";
import type { ItemData } from "./RequisitionItemsEditor";

interface Props {
  items: ItemData[];
  total: number;
  qb: QbOrderCoding;
  addItem: () => void;
  updateItem: (index: number, field: keyof ItemData, value: string) => void;
  patchItem: (index: number, patch: LineCoding) => void;
  deleteItem: (index: number) => void;
  suggestions: ReturnType<typeof useQbLineSuggestions>;
}

export const requisitionLineKey = (item: ItemData, index: number) => String(item.id ?? item.tempId ?? index);

const NUMBER_FIELDS = [
  { field: "quantity", label: "Quantity", type: "number", step: "any", min: "0.001" },
  { field: "unit", label: "Unit", type: "text", step: undefined, min: undefined },
  { field: "unitPrice", label: "Unit price", type: "number", step: "0.01", min: "0" },
] as const;

export function RequisitionQbItemCards({ items, total, qb, addItem, updateItem, patchItem, deleteItem, suggestions }: Props) {
  return (
    <div className="mb-6 grid gap-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium sm:text-base">Items</h4>
        <div className="flex items-center gap-2">
          {items.length > 1 && (
            <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => {
              const patch = copyableCoding(items[0]);
              items.slice(1).forEach((item, i) => {
                patchItem(i + 1, patch);
                suggestions.noteEdit(requisitionLineKey(item, i + 1), patch);
              });
            }}>
              Copy line 1 to all
            </Button>
          )}
          <Button type="button" onClick={addItem} variant="outline" size="sm" className="h-8">
            <Plus className="mr-1 h-4 w-4" />
            Add Item
          </Button>
        </div>
      </div>

      {items.map((item, index) => (
        <div key={requisitionLineKey(item, index)} className="grid gap-3 rounded-lg border border-border bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Line {index + 1}</span>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tabular-nums">
                {formatCurrency((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0))}
              </span>
              <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => deleteItem(index)} aria-label={`Remove item ${index + 1}`}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </div>
          <Input
            value={item.description}
            onChange={(e) => updateItem(index, "description", e.target.value)}
            onBlur={() => void suggestions.suggest([requisitionLineKey(item, index)])}
            placeholder="Item description"
            aria-label={`Item ${index + 1} description`}
          />
          <div className="grid grid-cols-3 gap-2">
            {NUMBER_FIELDS.map((f) => (
              <label key={f.field} className="grid min-w-0 gap-1">
                <span className="text-xs font-medium text-muted-foreground">{f.label}</span>
                <Input
                  type={f.type}
                  step={f.step}
                  min={f.min}
                  value={item[f.field]}
                  onChange={(e) => updateItem(index, f.field, e.target.value)}
                  aria-label={`Item ${index + 1} ${f.label.toLowerCase()}`}
                />
              </label>
            ))}
          </div>
          <QbLineCodingFields
            lineKey={requisitionLineKey(item, index)}
            lineNumber={index + 1}
            value={item}
            qb={qb}
            suggested={suggestions.marks[requisitionLineKey(item, index)]}
            onChange={(patch) => {
              patchItem(index, patch);
              suggestions.noteEdit(requisitionLineKey(item, index), patch);
            }}
          />
        </div>
      ))}

      <div className="flex items-center justify-between rounded-lg bg-muted/40 p-3">
        <span className="text-sm font-medium">Total Amount:</span>
        <span className="text-base font-bold tabular-nums">{formatCurrency(total)}</span>
      </div>
    </div>
  );
}
