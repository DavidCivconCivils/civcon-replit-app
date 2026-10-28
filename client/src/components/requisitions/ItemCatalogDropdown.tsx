import { MutableRefObject } from "react";
import { UseFormReturn } from "react-hook-form";
import { SupplierItem } from "@shared/schema";
import { DropdownPortal } from "@/components/ui/dropdown-portal";
import { Plus } from "lucide-react";
import { FormValues, ItemToAdd, getFilteredSupplierItems } from "./requisitionFormSchema";

export type DropdownKey = number | string | null;

// State shared by the desktop and mobile item editors
export interface ItemEditorSharedProps {
  form: UseFormReturn<FormValues>;
  fields: { id: string }[];
  watchedItems: FormValues["items"];
  supplierItems: SupplierItem[];
  dropdownOpen: DropdownKey;
  setDropdownOpen: (key: DropdownKey) => void;
  triggerRefs: MutableRefObject<Record<string, HTMLInputElement | null>>;
  calculateTotals: () => void;
  onRequestAddToCatalog: (item: ItemToAdd) => void;
  removeItem: (index: number) => void;
}

interface ItemCatalogDropdownProps {
  form: UseFormReturn<FormValues>;
  index: number;
  value: string;
  onChange: (value: string) => void;
  supplierItems: SupplierItem[];
  triggerElement: HTMLInputElement | null;
  onClose: () => void;
  calculateTotals: () => void;
  onRequestAddToCatalog: (item: ItemToAdd) => void;
}

export function ItemCatalogDropdown({
  form,
  index,
  value,
  onChange,
  supplierItems,
  triggerElement,
  onClose,
  calculateTotals,
  onRequestAddToCatalog,
}: ItemCatalogDropdownProps) {
  const filteredItems = getFilteredSupplierItems(value || "", supplierItems);

  return (
    <DropdownPortal
      isOpen={true}
      onClose={onClose}
      triggerRef={{ current: triggerElement }}
      maxHeight="18rem"
      className="max-w-[calc(100vw-2rem)]"
    >
      {supplierItems && supplierItems.length > 0 ? (
        filteredItems.map((item) => (
          <div
            key={item.id}
            className="px-4 py-3 text-sm cursor-pointer hover:bg-blue-50 border-b border-border last:border-b-0"
            onMouseDown={(e) => {
              e.preventDefault();
              onChange(item.itemName);
              form.setValue(`items.${index}.unitPrice`, Number(item.unitPrice) || 0, {
                shouldValidate: true,
              });
              form.setValue(`items.${index}.unit`, item.unit || "Each", {
                shouldValidate: true,
              });
              calculateTotals();
              onClose();
            }}
          >
            <div className="font-medium text-foreground">{item.itemName}</div>
            <div className="text-xs text-muted-foreground mt-1">£{item.unitPrice} per {item.unit}</div>
          </div>
        ))
      ) : (
        <div className="px-4 py-3 text-sm text-muted-foreground text-center">
          {supplierItems === undefined ? 'Loading items...' : 'No items found in catalog'}
        </div>
      )}

      {value && value.trim() && !(supplierItems || []).some(item =>
        item?.itemName?.toLowerCase() === value.toLowerCase()
      ) && (
        <div
          className="px-4 py-3 text-sm cursor-pointer hover:bg-green-50 border-t-2 border-green-200 text-green-700 flex items-center font-medium"
          onMouseDown={(e) => {
            e.preventDefault();
            onRequestAddToCatalog({
              index,
              description: value,
              unit: form.getValues(`items.${index}.unit`) || "Each",
              unitPrice: String(form.getValues(`items.${index}.unitPrice`) ?? "0")
            });
            onClose();
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add "{value}" to catalog
        </div>
      )}
    </DropdownPortal>
  );
}
