import { useState, useEffect } from "react";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, formatApiError } from "@/lib/queryClient";

type CertificationType = {
  id: number;
  name: string;
  description: string | null;
  category: string | null;
  validityPeriodMonths: number | null;
  isRequired: boolean;
  sortOrder: number;
};

type EditCertificationModalProps = {
  certificationType: CertificationType | null;
  isOpen: boolean;
  onClose: () => void;
};

export default function EditCertificationModal({
  certificationType,
  isOpen,
  onClose
}: EditCertificationModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [validityPeriodMonths, setValidityPeriodMonths] = useState("");
  const [isRequired, setIsRequired] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Populate form when certification type changes
  useEffect(() => {
    if (certificationType) {
      setName(certificationType.name);
      setDescription(certificationType.description || "");
      setCategory(certificationType.category || "");
      setValidityPeriodMonths(certificationType.validityPeriodMonths?.toString() || "");
      setIsRequired(certificationType.isRequired);
    }
  }, [certificationType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!certificationType) return;
    if (!name.trim()) {
      toast({
        title: "Error",
        description: "Certification name is required",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      
      await apiRequest('PUT', `/api/training/certification-types/${certificationType.id}`, {
        name: name.trim(),
        description: description.trim() || null,
        category: category.trim() || null,
        validityPeriodMonths: validityPeriodMonths ? parseInt(validityPeriodMonths) : null,
        isRequired,
      });

      queryClient.invalidateQueries({ queryKey: ["/api/training/certification-types"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] });

      toast({
        title: "Success",
        description: "Certification updated successfully",
      });

      onClose();
    } catch (error) {
      toast({
        title: "Error",
        description: formatApiError(error, "Failed to update certification. Please try again."),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  const dialogRef = useDialogA11y(isOpen && !!certificationType, handleClose);

  if (!isOpen || !certificationType) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div 
        className="bg-white dark:bg-muted rounded-2xl max-w-md w-full p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-cert-type-title"
      >
        <div className="flex justify-between items-center mb-6">
          <h2 id="edit-cert-type-title" className="text-2xl font-bold text-foreground dark:text-white">
            Edit Certification
          </h2>
          <button
            onClick={handleClose}
            aria-label="Close"
            disabled={isSubmitting}
            className="p-2 hover:bg-muted dark:hover:bg-muted rounded-lg transition-colors disabled:opacity-50"
            data-testid="button-close-edit-cert"
          >
            <X className="w-5 h-5 text-muted-foreground dark:text-muted-foreground" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
              Certification Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-4 py-2.5 border-2 border-border dark:border-border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-muted dark:text-white disabled:opacity-50"
              placeholder="e.g., CPCS - Construction Plant Competence Scheme"
              required
              data-testid="input-cert-name"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSubmitting}
              rows={3}
              className="w-full px-4 py-2.5 border-2 border-border dark:border-border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-muted dark:text-white disabled:opacity-50"
              placeholder="Brief description of the certification"
              data-testid="input-cert-description"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
              Category
            </label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-4 py-2.5 border-2 border-border dark:border-border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-muted dark:text-white disabled:opacity-50"
              placeholder="e.g., Safety, Technical, Management"
              data-testid="input-cert-category"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
              Validity Period (months)
            </label>
            <input
              type="number"
              value={validityPeriodMonths}
              onChange={(e) => setValidityPeriodMonths(e.target.value)}
              disabled={isSubmitting}
              min="1"
              className="w-full px-4 py-2.5 border-2 border-border dark:border-border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-muted dark:text-white disabled:opacity-50"
              placeholder="e.g., 36"
              data-testid="input-cert-validity"
            />
          </div>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={isRequired}
              onChange={(e) => setIsRequired(e.target.checked)}
              disabled={isSubmitting}
              className="mt-1"
              data-testid="checkbox-cert-required"
            />
            <span>
              <span className="block text-sm font-semibold text-foreground dark:text-muted-foreground">Required for all active employees</span>
              <span className="block text-xs text-muted-foreground">Employees with no record of this certification are flagged as missing.</span>
            </span>
          </label>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-2.5 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:bg-muted dark:hover:bg-muted rounded-lg font-semibold disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold disabled:opacity-50"
              data-testid="button-save-cert"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
