import { Dispatch, SetStateAction } from "react";
import { UseFormReturn } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { SupplierItem } from "@shared/schema";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "./requisitionHelpers";
import { AddItemFormValues, FormValues, ItemToAdd, filterValidItems } from "./requisitionFormSchema";

interface UseRequisitionFormMutationsArgs {
  form: UseFormReturn<FormValues>;
  onSuccess?: () => void;
  setPreviewVisible: (visible: boolean) => void;
  itemToAdd: ItemToAdd | null;
  setItemToAdd: (item: ItemToAdd | null) => void;
  setShowAddItemDialog: (open: boolean) => void;
  supplierItems: SupplierItem[];
  setSupplierItems: Dispatch<SetStateAction<SupplierItem[]>>;
  watchedSupplierId: FormValues["supplierId"];
  calculateTotals: () => void;
}

export function useRequisitionFormMutations({
  form,
  onSuccess,
  setPreviewVisible,
  itemToAdd,
  setItemToAdd,
  setShowAddItemDialog,
  supplierItems,
  setSupplierItems,
  watchedSupplierId,
  calculateTotals,
}: UseRequisitionFormMutationsArgs) {
  const { toast } = useToast();

  const createRequisition = async (values: FormValues, emailToFinance = false) => {
    // Filter out empty or invalid items before submission
    const validItems = filterValidItems(values.items);

    if (!validItems || validItems.length === 0) {
      console.error("No valid items found! Original items:", values.items);
      throw new Error("Cannot create requisition without valid items");
    }

    return await apiRequest("POST", "/api/requisitions", {
      ...values,
      items: validItems,
      emailToFinance,
    });
  };

  const mutation = useMutation({
    mutationFn: async (values: FormValues & { emailToFinance?: boolean }) => {
      // Make a deep copy of values BEFORE any resets to prevent corruption
      const valuesCopy = JSON.parse(JSON.stringify(values));
      const emailSent = values.emailToFinance;

      // Submit FIRST before any UI changes
      const result = await createRequisition(valuesCopy, valuesCopy.emailToFinance);

      toast({
        title: "Requisition Created",
        description: emailSent
          ? "Your requisition has been successfully submitted and emailed to finance team."
          : "Your requisition has been successfully submitted for approval.",
      });

      form.reset();
      setPreviewVisible(false);
      if (onSuccess) onSuccess();

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Submission Failed",
        description: getApiErrorMessage(error, "Your requisition could not be submitted. Please check your details and try again."),
        variant: "destructive",
      });
    },
  });

  const addItemMutation = useMutation({
    mutationFn: async (data: AddItemFormValues & { supplierId: number; itemName?: string }) => {
      return await apiRequest("POST", `/api/suppliers/${data.supplierId}/items`, data);
    },
    onSuccess: (newItem: any) => {
      toast({
        title: "Item Added",
        description: "The item has been added to the supplier catalog and automatically selected.",
      });

      setSupplierItems(prevItems => [...prevItems, newItem]);

      // Auto-populate the requisition line from itemToAdd, since the API response might be incomplete
      if (itemToAdd && typeof itemToAdd.index === 'number') {
        const index = itemToAdd.index;

        form.setValue(`items.${index}.description`, itemToAdd.description, {
          shouldValidate: true,
        });
        form.setValue(`items.${index}.unitPrice`, Number(itemToAdd.unitPrice), {
          shouldValidate: true,
        });
        form.setValue(`items.${index}.unit`, itemToAdd.unit, {
          shouldValidate: true,
        });

        // Force a form re-render and recalculate totals
        setTimeout(() => {
          form.trigger(`items.${index}.description`);
          form.trigger(`items.${index}.unitPrice`);
          form.trigger(`items.${index}.unit`);
          calculateTotals();
        }, 100);
      }

      setShowAddItemDialog(false);
      setItemToAdd(null);

      queryClient.invalidateQueries({ queryKey: ['/api/suppliers', watchedSupplierId, 'items'] });
    },
    onError: (error: Error) => {
      console.error("Failed to add item:", error);
      toast({
        title: "Failed to Add Item",
        description: error.message || "Failed to add item to the supplier catalog.",
        variant: "destructive",
      });
    },
  });

  const handleAddItemToSupplier = () => {
    if (!itemToAdd || !watchedSupplierId) return;

    const existingItem = supplierItems.find(item =>
      item.itemName.toLowerCase() === itemToAdd.description.toLowerCase()
    );

    if (existingItem) {
      toast({
        title: "Item Already Exists",
        description: "An item with the same name already exists in this supplier's catalog.",
        variant: "destructive",
      });
      return;
    }

    addItemMutation.mutate({
      supplierId: watchedSupplierId,
      itemName: itemToAdd.description,
      description: itemToAdd.description,
      unit: itemToAdd.unit,
      unitPrice: String(parseFloat(itemToAdd.unitPrice) || 0)
    });
  };

  return { mutation, addItemMutation, handleAddItemToSupplier };
}
