import { FormField } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownPortal } from "@/components/ui/dropdown-portal";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import { Plus, Trash2 } from "lucide-react";
import { UNIT_OPTIONS } from "./requisitionFormSchema";
import { ItemCatalogDropdown, ItemEditorSharedProps } from "./ItemCatalogDropdown";

const HEADER_CLASS = "px-4 py-3 text-center text-xs font-medium text-muted-foreground tracking-wider";

export function RequisitionItemsDesktopTable({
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
  const { toast } = useToast();

  return (
    <div className="hidden md:block border rounded-md">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-border">
        <thead className="bg-muted">
          <tr>
            <th className={`${HEADER_CLASS} w-12`}>#</th>
            <th className={HEADER_CLASS}>Description</th>
            <th className={HEADER_CLASS}>Quantity</th>
            <th className={HEADER_CLASS}>Unit</th>
            <th className={HEADER_CLASS}>Unit Price</th>
            <th className={HEADER_CLASS}>Total</th>
            <th className={`${HEADER_CLASS} w-16`}>Action</th>
          </tr>
        </thead>
        <tbody className="bg-card divide-y divide-border">
          {fields.map((field, index) => (
            <tr key={field.id}>
              <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground text-center">{index + 1}</td>
              <td className="px-4 py-2 static">
                <FormField
                  control={form.control}
                  name={`items.${index}.description`}
                  render={({ field }) => (
                    <div className="w-full">
                      <input
                        ref={(el) => {
                          triggerRefs.current[`desc-${index}`] = el;
                        }}
                        type="text"
                        data-dropdown-trigger={index}
                        value={field.value || ""}
                        onChange={(e) => {
                          const value = e.target.value;
                          field.onChange(value);
                          // Ensure dropdown opens on typing
                          if (!dropdownOpen && value.length > 0) {
                            setDropdownOpen(index);
                          }
                        }}
                        onFocus={() => setDropdownOpen(index)}
                        placeholder="Type to search items or add new..."
                        className="w-full h-10 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      />

                      {dropdownOpen === index && (
                        <ItemCatalogDropdown
                          form={form}
                          index={index}
                          value={field.value}
                          onChange={field.onChange}
                          supplierItems={supplierItems}
                          triggerElement={triggerRefs.current[`desc-${index}`]}
                          onClose={() => setDropdownOpen(null)}
                          calculateTotals={calculateTotals}
                          onRequestAddToCatalog={onRequestAddToCatalog}
                        />
                      )}

                    </div>
                  )}
                />
              </td>
              <td className="px-4 py-2 whitespace-nowrap text-center">
                <FormField
                  control={form.control}
                  name={`items.${index}.quantity`}
                  render={({ field }) => (
                    <Input
                      {...field}
                      type="number"
                      min="0.001"
                      step="0.001"
                      className="block w-20 border-0 p-0 focus:ring-0 text-sm text-foreground text-center mx-auto"
                      placeholder="Qty"
                      onChange={(e) => {
                        field.onChange(parseFloat(e.target.value) || 0);
                        calculateTotals();
                      }}
                    />
                  )}
                />
              </td>
              <td className="px-4 py-2 static text-center">
                <FormField
                  control={form.control}
                  name={`items.${index}.unit`}
                  render={({ field }) => (
                    <div className="w-full">
                      <input
                        ref={(el) => {
                          triggerRefs.current[`unit-${index}`] = el;
                        }}
                        type="text"
                        data-dropdown-trigger={`unit-${index}`}
                        value={field.value || ""}
                        onChange={(e) => {
                          const value = e.target.value;
                          field.onChange(value);
                          // Ensure dropdown opens on typing
                          if (!dropdownOpen && value.length > 0) {
                            setDropdownOpen(`unit-${index}`);
                          }
                        }}
                        onFocus={() => setDropdownOpen(`unit-${index}`)}
                        placeholder="Select or search unit..."
                        className="w-full h-10 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-center"
                      />

                      <DropdownPortal
                        isOpen={dropdownOpen === `unit-${index}`}
                        onClose={() => setDropdownOpen(null)}
                        triggerRef={{ current: triggerRefs.current[`unit-${index}`] }}
                        maxHeight="15rem"
                        className="max-w-[calc(100vw-2rem)]"
                      >
                        {UNIT_OPTIONS
                          .filter(unit =>
                            !field.value ||
                            unit.toLowerCase().includes(field.value.toLowerCase())
                          )
                          .map((unit) => (
                            <div
                              key={unit}
                              className="px-4 py-3 text-sm cursor-pointer hover:bg-blue-50 border-b border-border last:border-b-0 text-center"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                field.onChange(unit);
                                calculateTotals();
                                setDropdownOpen(null);
                              }}
                            >
                              {unit}
                            </div>
                          ))}

                        {field.value && field.value.trim() && !UNIT_OPTIONS.some(unit => unit.toLowerCase() === field.value.toLowerCase()) && (
                          <div
                            className="px-4 py-3 text-sm cursor-pointer hover:bg-green-50 border-t-2 border-green-200 text-green-700 flex items-center justify-center font-medium"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              field.onChange(field.value);
                              calculateTotals();
                              setDropdownOpen(null);
                            }}
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            Add "{field.value}" as unit
                          </div>
                        )}
                      </DropdownPortal>
                    </div>
                  )}
                />
              </td>
              <td className="px-4 py-2 whitespace-nowrap text-center">
                <FormField
                  control={form.control}
                  name={`items.${index}.unitPrice`}
                  render={({ field }) => (
                    <Input
                      {...field}
                      type="number"
                      step="0.01"
                      min="0"
                      className="block w-24 border-0 p-0 focus:ring-0 text-sm text-foreground text-center mx-auto"
                      placeholder="0.00"
                      onChange={(e) => {
                        field.onChange(e);
                        calculateTotals();
                      }}
                    />
                  )}
                />
              </td>
              <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground text-center">
                {formatCurrency(Number(watchedItems[index]?.totalPrice || 0))}
              </td>
              <td className="px-4 py-2 whitespace-nowrap text-center">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className="h-8 w-8 p-0"
                  onClick={() => {
                    if (fields.length > 1) {
                      removeItem(index);
                    } else {
                      toast({
                        title: "Cannot Remove",
                        description: "At least one item is required.",
                        variant: "destructive",
                      });
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={5} className="px-4 py-3 text-right font-medium">Total:</td>
            <td className="px-4 py-3 font-medium">
              {formatCurrency(parseFloat(form.watch("totalAmount")))}
            </td>
            <td></td>
          </tr>
        </tfoot>
      </table>
      </div>
    </div>
  );
}
