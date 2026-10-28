import { Supplier } from "@shared/schema";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DeleteSupplierDialogProps {
  supplier: Supplier | null;
  cascadeMessage: string | null;
  isPending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteSupplierDialog({ supplier, cascadeMessage, isPending, onConfirm, onCancel }: DeleteSupplierDialogProps) {
  return (
    <AlertDialog open={!!supplier} onOpenChange={(open) => { if (!open) onCancel(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{cascadeMessage ? "Delete related records too?" : `Delete ${supplier?.name ?? "supplier"}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {cascadeMessage ?? "This permanently deletes the supplier and cannot be undone. Consider archiving it instead."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel} data-testid="button-cancel-delete">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              // Keep the dialog open: the server may ask for a second confirmation.
              e.preventDefault();
              onConfirm();
            }}
            disabled={isPending}
            className="bg-red-600 hover:bg-red-700"
            data-testid="button-confirm-delete"
          >
            {isPending ? "Deleting..." : cascadeMessage ? "Delete everything" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
