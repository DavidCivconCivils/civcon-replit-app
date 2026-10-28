import { Requisition } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/utils";

interface CancelRequisitionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requisition: Requisition | null;
  projectName: (id: number | null) => string;
  supplierName: (id: number | null, fallback: string) => string;
  onKeep: () => void;
  onConfirm: () => void;
  isPending: boolean;
}

export function CancelRequisitionDialog({
  open,
  onOpenChange,
  requisition,
  projectName,
  supplierName,
  onKeep,
  onConfirm,
  isPending,
}: CancelRequisitionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel Requisition</DialogTitle>
          <DialogDescription>
            Are you sure you want to cancel this requisition? This action cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {requisition && (
          <div className="py-4">
            <p className="text-sm font-semibold">Requisition Details:</p>
            <div className="mt-2 space-y-1 text-sm">
              <p>Requisition #: <span className="font-mono">{requisition.requisitionNumber}</span></p>
              <p>Project: {projectName(requisition.projectId)}</p>
              <p>Supplier: {supplierName(requisition.supplierId, `Supplier ${requisition.supplierId}`)}</p>
              <p>Total: {formatCurrency(parseFloat(requisition.totalAmount.toString()))}</p>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onKeep}>
            No, Keep it
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isPending}
          >
            {isPending ? (
              <span className="flex items-center">
                <span className="animate-spin mr-2 h-4 w-4 border-2 border-b-transparent rounded-full"></span>
                Cancelling...
              </span>
            ) : (
              "Yes, Cancel Requisition"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
