import { FormField } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/utils";
import { Trash2 } from "lucide-react";
import { ItemCatalogDropdown, ItemEditorSharedProps } from "./ItemCatalogDropdown";

export function RequisitionItemsMobileList({
  form,
  fields,
  watchedItems,
  supplierItems,
  dropdownOpen,
  setDropdownOpen,
  triggerRefs,
  calculateTotals,
  onRequestAddToCatalog,
  removeItem,
}: ItemEditorSharedProps) {
  return (
    <div className="md:hidden space-y-4">
      {fields.map((field, index) => (
        <div key={field.id} className="bg-card border border-border rounded-lg p-4">
          <div className="flex justify-between items-start mb-3">
            <span className="text-sm font-medium text-muted-foreground">Item #{index + 1}</span>
            {fields.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeItem(index)}
                className="text-red-600 hover:text-red-700 hover:bg-red-50 p-1 h-auto"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>

          <div className="space-y-3">
            {/* Description Field */}
            <FormField
              control={form.control}
              name={`items.${index}.description`}
              render={({ field }) => (
                <div>
                  <label className="text-sm font-medium text-foreground mb-1 block">Description</label>
                  <div>
                    <input
                      ref={(el) => {
                        triggerRefs.current[`mobile-desc-${index}`] = el;
                      }}
                      type="text"
                      value={field.value || ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        field.onChange(value);
                        if (!dropdownOpen && value.length > 0) {
                          setDropdownOpen(`mobile-${index}`);
                        }
                      }}
                      onFocus={() => setDropdownOpen(`mobile-${index}`)}
                      placeholder="Type to search items or add new..."
                      className="w-full h-10 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />

                    {dropdownOpen === `mobile-${index}` && (
                      <ItemCatalogDropdown
                        form={form}
                        index={index}
                        value={field.value}
                        onChange={field.onChange}
                        supplierItems={supplierItems}
                        triggerElement={triggerRefs.current[`mobile-desc-${index}`]}
                        onClose={() => setDropdownOpen(null)}
                        calculateTotals={calculateTotals}
                        onRequestAddToCatalog={onRequestAddToCatalog}
                      />
                    )}
                  </div>
                </div>
              )}
            />

            {/* Quantity and Unit Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name={`items.${index}.quantity`}
                render={({ field }) => (
                  <div>
                    <label className="text-sm font-medium text-foreground mb-1 block">Quantity</label>
                    <Input
                      {...field}
                      type="number"
                      min="0.001"
                      step="0.001"
                      className="text-sm"
                      placeholder="Qty"
                      onChange={(e) => {
                        field.onChange(parseFloat(e.target.value) || 0);
                        calculateTotals();
                      }}
                    />
                  </div>
                )}
              />

              <FormField
                control={form.control}
                name={`items.${index}.unit`}
                render={({ field }) => (
                  <div>
                    <label className="text-sm font-medium text-foreground mb-1 block">Unit</label>
                    <input
                      type="text"
                      value={field.value || ""}
                      onChange={(e) => field.onChange(e.target.value)}
                      placeholder="Unit"
                      className="w-full h-10 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>
                )}
              />
            </div>

            {/* Unit Price Row */}
            <FormField
              control={form.control}
              name={`items.${index}.unitPrice`}
              render={({ field }) => (
                <div>
                  <label className="text-sm font-medium text-foreground mb-1 block">Unit Price</label>
                  <Input
                    {...field}
                    type="number"
                    min="0"
                    step="0.01"
                    className="text-sm"
                    placeholder="0.00"
                    onChange={(e) => {
                      field.onChange(e.target.value);
                      calculateTotals();
                    }}
                  />
                </div>
              )}
            />

            {/* Total Price Display */}
            <div className="pt-2 border-t border-border">
              <div className="flex justify-between items-center text-sm">
                <span className="font-medium text-foreground">Item Total:</span>
                <span className="font-medium text-foreground">
                  {formatCurrency(Number(watchedItems[index]?.totalPrice || 0))}
                </span>
              </div>
            </div>
          </div>
        </div>
      ))}

      {/* Total for Mobile */}
      <div className="bg-muted border border-border rounded-lg p-4">
        <div className="flex justify-between items-center">
          <span className="text-lg font-semibold text-foreground">Total:</span>
          <span className="text-lg font-semibold text-foreground">
            {formatCurrency(parseFloat(form.watch("totalAmount")))}
          </span>
        </div>
      </div>
    </div>
  );
}
