import type { UseFormReturn, UseFieldArrayReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Plus, Trash2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { PurchaseOrderEditFormValues } from "./purchaseOrderEditSchema";
import QbLineCodingFields from "@/components/quickbooks/QbLineCodingFields";
import type { QbOrderCoding } from "@/hooks/useQbOrderCoding";
import { copyableCoding, type LineCoding } from "@/lib/qbLineCoding";
import type { useQbLineSuggestions } from "@/hooks/useQbLineSuggestions";

interface PurchaseOrderEditItemsProps {
  form: UseFormReturn<PurchaseOrderEditFormValues>;
  fields: UseFieldArrayReturn<PurchaseOrderEditFormValues, "items">["fields"];
  append: UseFieldArrayReturn<PurchaseOrderEditFormValues, "items">["append"];
  remove: UseFieldArrayReturn<PurchaseOrderEditFormValues, "items">["remove"];
  qb: QbOrderCoding;
  suggestions: ReturnType<typeof useQbLineSuggestions>;
}

export function PurchaseOrderEditItems({ form, fields, append, remove, qb, suggestions }: PurchaseOrderEditItemsProps) {
  const watched = form.watch("items") ?? [];
  const copyFirstToAll = () => {
    const patch = copyableCoding(watched[0] ?? {});
    for (let i = 1; i < fields.length; i++) {
      setCoding(i, patch);
      suggestions.noteEdit(fields[i].id, patch);
    }
  };
  const setCoding = (index: number, patch: LineCoding) => {
    (Object.keys(patch) as (keyof LineCoding)[]).forEach((key) =>
      form.setValue(`items.${index}.${key}`, patch[key], { shouldDirty: true }));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex justify-between items-center">
          Edit Items
          <div className="flex items-center gap-2">
          {qb.enabled && fields.length > 1 && (
            <Button type="button" variant="outline" size="sm" onClick={copyFirstToAll}>
              Copy line 1 to all
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              append({ description: "", quantity: 1, unit: "", unitPrice: 0 });
            }}
          >
            <Plus className="h-4 w-4 mr-1" />
            Add Item
          </Button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {fields.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-muted-foreground">No items added yet. Click "Add Item" to start.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {fields.map((field, index) => (
              <div key={field.id} className={qb.enabled ? "grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-border bg-card p-3" : "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-4 p-4 border rounded-lg"}>
                {qb.enabled && (
                  <div className="col-span-full flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">Line {index + 1}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold tabular-nums">
                        {formatCurrency((Number(watched[index]?.quantity) || 0) * (Number(watched[index]?.unitPrice) || 0))}
                      </span>
                      <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => remove(index)} aria-label={`Remove item ${index + 1}`}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                )}
                <div className={qb.enabled ? "col-span-full" : "sm:col-span-2 md:col-span-2"}>
                  <FormField
                    control={form.control}
                    name={`items.${index}.description`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder="Item description"
                            onBlur={() => {
                              field.onBlur();
                              if (qb.enabled) void suggestions.suggest([fields[index].id]);
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                      
                <div>
                  <FormField
                    control={form.control}
                    name={`items.${index}.quantity`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Quantity</FormLabel>
                        <FormControl>
                          <Input {...field} type="number" min="0.001" step="any" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                      
                <div>
                  <FormField
                    control={form.control}
                    name={`items.${index}.unit`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Unit</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="e.g., each, kg, m" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                      
                <div>
                  <FormField
                    control={form.control}
                    name={`items.${index}.unitPrice`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Unit Price</FormLabel>
                        <FormControl>
                          <Input {...field} type="number" step="0.01" min="0" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                      
                <div className={qb.enabled ? "hidden" : "flex items-end sm:col-span-2 md:col-span-1"}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => remove(index)}
                    className="text-red-600 hover:text-red-700 w-full md:w-auto"
                    aria-label={`Remove item ${index + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                {qb.enabled && (
                  <div className="col-span-full">
                    <QbLineCodingFields
                      lineKey={field.id}
                      lineNumber={index + 1}
                      value={form.watch(`items.${index}`) ?? {}}
                      qb={qb}
                      suggested={suggestions.marks[field.id]}
                      onChange={(patch) => {
                        setCoding(index, patch);
                        suggestions.noteEdit(field.id, patch);
                      }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
