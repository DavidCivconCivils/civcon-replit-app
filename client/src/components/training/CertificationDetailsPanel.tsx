import { X, Calendar, User, CheckCircle, XCircle, AlertCircle, Trash2 } from "lucide-react";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ExpiryDateDisplay } from "./ExpiryDateDisplay";
import { getCertificationStatus } from "@/lib/utils";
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

type CertificationType = {
  id: number;
  name: string;
  description: string | null;
  category: string | null;
  validityPeriodMonths: number | null;
  isRequired: boolean;
  sortOrder: number;
};

type Employee = {
  id: number;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  role: string;
  department: string | null;
  startDate: string | null;
  status: string;
};

type EmployeeCertificationWithEmployee = {
  id: number;
  employeeId: number;
  certificationTypeId: number;
  certificateNumber: string | null;
  issueDate: string;
  expiryDate: string;
  status: string;
  documentUrl: string | null;
  notes: string | null;
  employee: Employee;
};

type CertificationDetailsPanelProps = {
  certificationType: CertificationType | null;
  isOpen: boolean;
  onClose: () => void;
  /** Render in the page flow (wide screens) instead of as a slide-over drawer. */
  inline?: boolean;
};

export default function CertificationDetailsPanel({
  certificationType,
  isOpen,
  onClose,
  inline = false
}: CertificationDetailsPanelProps) {
  const { toast } = useToast();
  const [certToDelete, setCertToDelete] = useState<EmployeeCertificationWithEmployee | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  const { data: employeeCertifications = [] } = useQuery<EmployeeCertificationWithEmployee[]>({
    queryKey: [`/api/training/certification-types/${certificationType?.id}/employees`],
    enabled: !!certificationType?.id && isOpen,
  });

  const deleteMutation = useMutation({
    mutationFn: async (certId: number) => {
      await apiRequest("DELETE", `/api/training/certifications/${certId}`, null);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/training/certification-types/${certificationType?.id}/employees`] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] });
      toast({
        title: "Certification Removed",
        description: "The certification has been removed from the employee.",
      });
      setCertToDelete(null);
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: formatApiError(error, "Failed to remove certification. Please try again."),
      });
    },
  });

  const handleDeleteConfirm = () => {
    if (certToDelete) {
      deleteMutation.mutate(certToDelete.id);
    }
  };

  const { user } = useAuth();
  const { can } = usePermissions();
  const canManage = can("training.manage");
  const panelRef = useDialogA11y(isOpen && !!certificationType && !inline, onClose);
  const titleId = inline ? "cert-type-details-title-inline" : "cert-type-details-title";

  if (!isOpen || !certificationType) return null;

  // Inactive employees are hidden (and left out of the counts) unless "Show inactive" is on.
  const inactiveCount = employeeCertifications.filter(cert => cert.employee.status !== "active").length;
  const visibleCerts = showInactive
    ? employeeCertifications
    : employeeCertifications.filter(cert => cert.employee.status === "active");

  const statusOf = (cert: EmployeeCertificationWithEmployee) => getCertificationStatus(cert);
  const countable = visibleCerts.filter(cert => cert.employee.status === "active");
  const expiredCerts = countable.filter(cert => ["Expired", "Revoked", "Suspended"].includes(statusOf(cert)));
  const expiringSoonCerts = countable.filter(cert => statusOf(cert) === "Expiring Soon");
  const validCerts = countable.filter(cert => statusOf(cert) === "Valid");

  const getStatusBadge = (cert: EmployeeCertificationWithEmployee) => {
    const status = statusOf(cert);

    if (status === "Revoked" || status === "Suspended") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400">
          <XCircle className="w-3 h-3" />
          {status}
        </span>
      );
    }

    if (status === "Expired") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400">
          <XCircle className="w-3 h-3" />
          Expired
        </span>
      );
    }

    if (status === "Expiring Soon") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400">
          <AlertCircle className="w-3 h-3" />
          Expiring Soon
        </span>
      );
    }
    
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">
        <CheckCircle className="w-3 h-3" />
        Valid
      </span>
    );
  };

  return (
    <>
      {!inline && (
        <div
          className="fixed inset-0 bg-black/50 z-40"
          onClick={onClose}
        />
      )}

      <div
        ref={panelRef}
        role={inline ? undefined : "dialog"}
        aria-modal={inline ? undefined : true}
        aria-labelledby={titleId}
        className={inline
          ? "glass-panel overflow-hidden"
          : "fixed top-0 right-0 h-full w-full md:w-[500px] bg-white dark:bg-muted shadow-2xl z-50 overflow-y-auto"}
      >
        <div className={`bg-gradient-to-r from-blue-600 to-blue-700 dark:from-blue-700 dark:to-blue-800 p-6 ${inline ? "" : "sticky top-0 z-10"}`}>
          <div className="flex justify-between items-start">
            <div className="flex-1 pr-4">
              <h2 id={titleId} className="text-2xl font-bold text-white mb-1 line-clamp-2">
                {certificationType.name}
              </h2>
              <div className="flex flex-wrap gap-2 mt-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-green-500 text-white">
                  <CheckCircle className="w-3 h-3" />
                  Valid: {validCerts.length}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-orange-500 text-white">
                  <AlertCircle className="w-3 h-3" />
                  Expiring: {expiringSoonCerts.length}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-red-500 text-white">
                  <XCircle className="w-3 h-3" />
                  Expired: {expiredCerts.length}
                </span>
              </div>
            </div>
            
            {!inline && (
              <button
                onClick={onClose}
                aria-label="Close"
                className="p-2 hover:bg-white/20 rounded-lg transition-colors flex-shrink-0"
                data-testid="button-close-cert-details"
              >
                <X className="w-6 h-6 text-white" />
              </button>
            )}
          </div>
        </div>

        <div className="p-6">
          {certificationType.description && (
            <div className="mb-6 p-4 bg-muted dark:bg-muted rounded-lg">
              <p className="text-sm text-foreground dark:text-muted-foreground">{certificationType.description}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 mb-6">
            {certificationType.category && (
              <div className="p-4 bg-muted dark:bg-muted rounded-lg">
                <p className="text-xs text-muted-foreground dark:text-muted-foreground mb-1">Category</p>
                <p className="font-semibold text-foreground dark:text-white">{certificationType.category}</p>
              </div>
            )}
            {certificationType.validityPeriodMonths && (
              <div className="p-4 bg-muted dark:bg-muted rounded-lg">
                <p className="text-xs text-muted-foreground dark:text-muted-foreground mb-1">Validity Period</p>
                <p className="font-semibold text-foreground dark:text-white">{certificationType.validityPeriodMonths} months</p>
              </div>
            )}
          </div>

          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-bold text-foreground dark:text-white">
              Employees ({visibleCerts.length})
            </h3>
            {inactiveCount > 0 && (
              <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  data-testid="toggle-show-inactive-cert-employees"
                />
                Show inactive ({inactiveCount})
              </label>
            )}
          </div>

          {visibleCerts.length === 0 ? (
            <div className="text-center py-12 px-4">
              <User className="w-16 h-16 text-muted-foreground dark:text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground dark:text-muted-foreground font-medium">
                No employees have this certification yet
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleCerts.map((cert) => (
                  <div
                    key={cert.id}
                    className={`bg-white dark:bg-muted border-2 border-border dark:border-border rounded-lg p-4 hover:border-blue-500 dark:hover:border-blue-500 transition-colors ${cert.employee.status !== "active" ? "opacity-60" : ""}`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex-1">
                        <p className="font-semibold text-foreground dark:text-white">
                          {cert.employee.firstName} {cert.employee.lastName}
                          {cert.employee.status !== "active" && (
                            <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground border border-border">Inactive</span>
                          )}
                        </p>
                        <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                          {cert.employee.role}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {getStatusBadge(cert)}
                        {canManage && (
                        <button
                          onClick={() => setCertToDelete(cert)}
                          aria-label="Remove certification"
                          className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors group"
                          title="Remove certification"
                          data-testid={`button-delete-cert-${cert.id}`}
                        >
                          <Trash2 className="w-4 h-4 text-muted-foreground group-hover:text-red-600 dark:group-hover:text-red-400" />
                        </button>
                        )}
                      </div>
                    </div>

                  <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-border dark:border-border">
                    <div>
                      <p className="text-xs text-muted-foreground dark:text-muted-foreground mb-1">Issue Date</p>
                      <p className="text-sm font-medium text-foreground dark:text-white flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(cert.issueDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground dark:text-muted-foreground mb-1">Expiry Date</p>
                      <p className="text-sm font-medium flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-muted-foreground" />
                        <ExpiryDateDisplay date={cert.expiryDate} />
                      </p>
                    </div>
                  </div>

                  {cert.certificateNumber && (
                    <div className="mt-2">
                      <p className="text-xs text-muted-foreground dark:text-muted-foreground">Certificate #</p>
                      <p className="text-sm font-mono text-foreground dark:text-white">{cert.certificateNumber}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AlertDialog open={!!certToDelete} onOpenChange={(open) => !open && setCertToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <Trash2 className="w-5 h-5" />
              Remove Certification
            </AlertDialogTitle>
            <AlertDialogDescription>
              {certToDelete && (
                <div className="space-y-2">
                  <p>
                    Are you sure you want to remove <strong>{certificationType?.name}</strong> from{" "}
                    <strong>{certToDelete.employee.firstName} {certToDelete.employee.lastName}</strong>?
                  </p>
                  <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                    This action cannot be undone. The certification record will be permanently deleted from the system.
                  </p>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={deleteMutation.isPending}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
              data-testid="button-confirm-delete"
            >
              {deleteMutation.isPending ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                  Removing...
                </>
              ) : (
                "Remove Certification"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
