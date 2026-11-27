import { UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import RequisitionPreview from "./RequisitionPreview";
import { FormValues, ItemToAdd } from "./requisitionFormSchema";

interface DraftPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: UseFormReturn<FormValues>;
  projects: any[];
  suppliers: any[];
  user: any;
}

export function DraftRequisitionPreviewDialog({ open, onOpenChange, form, projects, suppliers, user }: DraftPreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Requisition Preview</DialogTitle>
        </DialogHeader>
        <RequisitionPreview
          requisition={{
            requisitionNumber: "DRAFT",
            project: projects.find(p => p.id === form.getValues("projectId")),
            supplier: suppliers.find(s => s.id === form.getValues("supplierId")),
            requestDate: form.getValues("requestDate"),
            deliveryDate: form.getValues("deliveryDate"),
            deliveryMethod: form.getValues("deliveryMethod"),
            deliveryAddress: form.getValues("deliveryAddress"),
            deliveryInstructions: form.getValues("deliveryInstructions") ?? "",
            items: form.getValues("items").map((item) => ({
              ...item,
              unitPrice: String(item.unitPrice),
              totalPrice: String(item.totalPrice),
            })),
            totalAmount: form.getValues("totalAmount"),
            status: "Draft",
            requestedById: user?.id || "",
            user: user,
          }}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close Preview
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface AddSupplierItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemToAdd: ItemToAdd | null;
  setItemToAdd: (updater: (prev: ItemToAdd | null) => ItemToAdd | null) => void;
  onSubmit: () => void;
  isPending: boolean;
}

const LABEL_CLASS = "text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70";

export function AddSupplierItemDialog({ open, onOpenChange, itemToAdd, setItemToAdd, onSubmit, isPending }: AddSupplierItemDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Item to Supplier Catalog</DialogTitle>
          <DialogDescription>
            This will add the item to this supplier's catalog for future use.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className={LABEL_CLASS}>
              Item Description
            </label>
            <Input
              value={itemToAdd?.description || ''}
              onChange={(e) => setItemToAdd(prev => prev ? {
                ...prev,
                description: e.target.value
              } : null)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className={LABEL_CLASS}>
                Unit
              </label>
              <Input
                value={itemToAdd?.unit || ''}
                onChange={(e) => setItemToAdd(prev => prev ? {
                  ...prev,
                  unit: e.target.value
                } : null)}
              />
            </div>
            <div className="space-y-2">
              <label className={LABEL_CLASS}>
                Unit Price
              </label>
              <Input
                type="number"
                step="0.01"
                value={itemToAdd?.unitPrice || ''}
                onChange={(e) => setItemToAdd(prev => prev ? {
                  ...prev,
                  unitPrice: e.target.value
                } : null)}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onSubmit}
            disabled={isPending}
          >
            {isPending ? "Adding..." : "Add to Catalog"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
