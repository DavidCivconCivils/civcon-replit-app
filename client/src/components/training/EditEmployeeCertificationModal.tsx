import { useState, useEffect } from "react";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { X } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

type CertificationType = {
  id: number;
  scheme: string | null;
  category: string | null;
  variant: string | null;
  name: string;
  description: string | null;
  validityPeriodMonths: number | null;
};

type EmployeeCertification = {
  id: number;
  employeeId: number;
  certificationTypeId: number;
  certificateNumber: string | null;
  issueDate: string;
  expiryDate: string;
  status: string;
  documentUrl: string | null;
  notes: string | null;
  certificationType: CertificationType;
};

type EditEmployeeCertificationModalProps = {
  certification: EmployeeCertification | null;
  isOpen: boolean;
  onClose: () => void;
};

export default function EditEmployeeCertificationModal({ certification, isOpen, onClose }: EditEmployeeCertificationModalProps) {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    certificateNumber: "",
    issueDate: "",
    expiryDate: "",
    status: "valid",
    documentUrl: "",
    notes: ""
  });

  useEffect(() => {
    if (certification && isOpen) {
      setFormData({
        certificateNumber: certification.certificateNumber || "",
        issueDate: certification.issueDate,
        expiryDate: certification.expiryDate,
        // Expired / expiring are worked out from the dates, so they show as "valid" (follows expiry date).
        status: ["pending", "revoked", "suspended"].includes(certification.status?.toLowerCase()) ? certification.status.toLowerCase() : "valid",
        documentUrl: certification.documentUrl || "",
        notes: certification.notes || ""
      });
    }
  }, [certification, isOpen]);

  const updateMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      await apiRequest("PUT", `/api/training/certifications/${certification!.id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/training/employees"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] });
      toast({
        title: "Certification Updated",
        description: `${certification?.certificationType.name} has been updated successfully.`,
      });
      onClose();
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: formatApiError(error, "Failed to update certification. Please try again."),
      });
    },
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate(formData);
  };

  const dialogRef = useDialogA11y(isOpen && !!certification, onClose);

  if (!isOpen || !certification) return null;

  return (
    <>
      <div 
        className="fixed inset-0 bg-black/60 z-40"
        onClick={onClose}
      />
      
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div 
          className="bg-white dark:bg-muted rounded-2xl shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-employee-cert-title"
        >
          <div className="sticky top-0 bg-white dark:bg-muted border-b border-border dark:border-border px-8 py-6 rounded-t-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 id="edit-employee-cert-title" className="text-2xl font-bold text-foreground dark:text-white">Edit Certification</h2>
                <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-1">
                  Update {certification.certificationType.name} details
                </p>
              </div>
              <button
                onClick={onClose}
                aria-label="Close"
                className="p-2 hover:bg-muted dark:hover:bg-muted rounded-lg"
                data-testid="button-close-modal"
              >
                <X className="w-6 h-6 text-muted-foreground" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-8">
            <div className="space-y-6">
              <div className="bg-blue-50 dark:bg-blue-900/20 border-2 border-blue-200 dark:border-blue-800 rounded-xl p-4">
                <p className="text-sm font-semibold text-blue-900 dark:text-blue-100 mb-2">
                  Certification Type: <span className="font-bold">{certification.certificationType.name}</span>
                </p>
                {(certification.certificationType.scheme || certification.certificationType.category || certification.certificationType.variant) && (
                  <div className="text-xs text-blue-800 dark:text-blue-200 space-y-1">
                    {certification.certificationType.scheme && (
                      <p><span className="font-semibold">Scheme:</span> {certification.certificationType.scheme}</p>
                    )}
                    {certification.certificationType.category && (
                      <p><span className="font-semibold">Category:</span> {certification.certificationType.category}</p>
                    )}
                    {certification.certificationType.variant && (
                      <p><span className="font-semibold">Variant:</span> {certification.certificationType.variant}</p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Certificate Number
                </label>
                <input
                  type="text"
                  name="certificateNumber"
                  value={formData.certificateNumber}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  placeholder="e.g., CERT-12345"
                  data-testid="input-certificate-number"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Issue Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="issueDate"
                    value={formData.issueDate}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                    data-testid="input-issue-date"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Expiry Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="expiryDate"
                    value={formData.expiryDate}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                    data-testid="input-expiry-date"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Status <span className="text-red-500">*</span>
                </label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  required
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  data-testid="select-status"
                >
                  <option value="valid">Active (valid / expiring / expired follows the expiry date)</option>
                  <option value="pending">Pending</option>
                  <option value="revoked">Revoked</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Document URL
                </label>
                <input
                  type="url"
                  name="documentUrl"
                  value={formData.documentUrl}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  placeholder="https://example.com/certificate.pdf"
                  data-testid="input-document-url"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Notes
                </label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleChange}
                  rows={3}
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white resize-none"
                  placeholder="Add any additional notes..."
                  data-testid="textarea-notes"
                />
              </div>
            </div>

            <div className="flex gap-4 mt-8">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-6 py-3 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground rounded-xl font-semibold hover:bg-muted dark:hover:bg-muted transition-colors"
                data-testid="button-cancel"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl font-semibold transition-colors"
                data-testid="button-save"
              >
                {updateMutation.isPending ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
