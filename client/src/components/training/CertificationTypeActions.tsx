import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MoreVertical, Edit, Trash2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { apiRequest, formatApiError } from "@/lib/queryClient";

type CertificationTypeSummary = {
  id: number;
  name: string;
  employeeCount: number;
};

// Edit/delete menu for a certification type row (training managers only).
export default function CertificationActions({ certType, onEdit }: {
  certType: CertificationTypeSummary;
  onEdit: () => void;
}) {
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={(e) => e.stopPropagation()}
            aria-label={`Actions for ${certType.name}`}
            data-testid={`button-more-actions-${certType.id}`}
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              onEdit();
            }}
            className="cursor-pointer"
            data-testid={`button-edit-${certType.id}`}
          >
            <Edit className="h-4 w-4 mr-2" />
            Edit Certification
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              setShowDeleteDialog(true);
            }}
            className="cursor-pointer text-red-600 dark:text-red-400 focus:text-red-600 dark:focus:text-red-400"
            data-testid={`button-delete-${certType.id}`}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete Certification
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DeleteCertificationDialog
        certType={certType}
        isOpen={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
      />
    </>
  );
}

function DeleteCertificationDialog({ certType, isOpen, onClose }: {
  certType: CertificationTypeSummary;
  isOpen: boolean;
  onClose: () => void;
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      await apiRequest('DELETE', `/api/training/certification-types/${certType.id}`);

      queryClient.invalidateQueries({ queryKey: ["/api/training/certification-types"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] });

      toast({
        title: "Certification deleted",
        description: `${certType.name} has been deleted successfully.`,
      });

      onClose();
    } catch (error) {
      toast({
        title: "Error",
        description: formatApiError(error, "Failed to delete certification. Please try again."),
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const dialogRef = useDialogA11y(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div 
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`delete-cert-type-${certType.id}`}
        className="bg-white dark:bg-muted rounded-2xl max-w-md w-full p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4 mb-4">
          <div className="w-12 h-12 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center flex-shrink-0">
            <XCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
          </div>
          <div className="flex-1">
            <h3 id={`delete-cert-type-${certType.id}`} className="text-xl font-bold text-foreground dark:text-white mb-1">
              Delete {certType.name}?
            </h3>
            <p className="text-sm text-muted-foreground dark:text-muted-foreground">
              This will permanently delete this certification type and remove it from all {certType.employeeCount} employee{certType.employeeCount !== 1 ? 's' : ''}.
            </p>
          </div>
        </div>

        <div className="bg-red-50 dark:bg-red-900/20 border-2 border-red-200 dark:border-red-800 rounded-lg p-4 mb-6">
          <p className="text-sm font-semibold text-red-900 dark:text-red-200">
            ⚠️ This action cannot be undone
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            disabled={isDeleting}
            className="flex-1 px-4 py-2.5 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:bg-muted dark:hover:bg-muted rounded-lg font-semibold disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={isDeleting}
            className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold disabled:opacity-50"
            data-testid="button-confirm-delete"
          >
            {isDeleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

