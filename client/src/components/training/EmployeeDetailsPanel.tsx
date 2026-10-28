import { X, Award, Calendar, AlertCircle, CheckCircle, XCircle, Clock, Trash2, Edit, Mail, Copy, MoreVertical, Pencil, UserCheck, UserX, Ban, Pause } from "lucide-react";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { useAuth } from "@/hooks/useAuth";
import { can } from "@shared/permissions";
import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { daysUntil, getCertificationStatus, getCertificationStatusConfig, parseDateOnly } from "@/lib/utils";
import EditEmployeeModal from "./EditEmployeeModal";
import EditEmployeeCertificationModal from "./EditEmployeeCertificationModal";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { ExpiryDateDisplay } from "./ExpiryDateDisplay";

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

type CertificationType = {
  id: number;
  name: string;
  description: string | null;
  scheme: string | null;
  category: string | null;
  variant: string | null;
  validityPeriodMonths: number | null;
  isRequired: boolean;
  sortOrder: number;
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
  employee: Employee;
  certificationType: CertificationType;
};

interface EmployeeDetailsPanelProps {
  employee: Employee | null;
  certifications: EmployeeCertification[];
  isOpen: boolean;
  onClose: () => void;
}

export default function EmployeeDetailsPanel({
  employee,
  certifications,
  isOpen,
  onClose
}: EmployeeDetailsPanelProps) {
  const { toast } = useToast();
  const [certToDelete, setCertToDelete] = useState<EmployeeCertification | null>(null);
  const [certToEdit, setCertToEdit] = useState<EmployeeCertification | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isSendReminderConfirmOpen, setIsSendReminderConfirmOpen] = useState(false);
  const [localStatus, setLocalStatus] = useState(employee?.status || 'active');

  useEffect(() => {
    if (employee) {
      setLocalStatus(employee.status);
    }
  }, [employee?.status]);

  const deleteMutation = useMutation({
    mutationFn: async (certId: number) => {
      await apiRequest("DELETE", `/api/training/certifications/${certId}`, null);
    },
    onSuccess: () => {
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

  const deleteEmployeeMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", `/api/training/employees/${employee!.id}`, null);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/training/employees"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] });
      toast({
        title: "Employee Deleted",
        description: `${employee!.firstName} ${employee!.lastName} and all certifications have been removed.`,
      });
      setIsDeleteConfirmOpen(false);
      onClose();
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: formatApiError(error, "Failed to delete employee. Please try again."),
      });
    },
  });

  const sendReminderMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/training/employees/${employee!.id}/send-reminder`, null);
    },
    onSuccess: () => {
      toast({
        title: "Reminder Sent",
        description: `Certification reminder email sent to ${employee!.firstName} ${employee!.lastName}.`,
      });
      setIsSendReminderConfirmOpen(false);
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: formatApiError(error, "Failed to send reminder. Please try again."),
      });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (newStatus: string) => {
      await apiRequest("PUT", `/api/training/employees/${employee!.id}`, { status: newStatus });
      return newStatus;
    },
    onMutate: async (newStatus) => {
      const previousStatus = localStatus;
      setLocalStatus(newStatus);
      return { previousStatus, employeeName: employee ? `${employee.firstName} ${employee.lastName}` : 'Employee' };
    },
    onSuccess: (newStatus, _, context) => {
      queryClient.refetchQueries({ queryKey: ["/api/training/employees"] });
      queryClient.refetchQueries({ queryKey: ["/api/training/certifications"] });
      toast({
        title: newStatus === 'active' ? "Employee Activated" : "Employee Deactivated",
        description: `${context?.employeeName} is now ${newStatus}.`,
      });
    },
    onError: (error: any, _, context) => {
      if (context?.previousStatus) {
        setLocalStatus(context.previousStatus);
      }
      toast({
        variant: "destructive",
        title: "Error",
        description: formatApiError(error, "Failed to update status. Please try again."),
      });
    },
  });

  const { user } = useAuth();
  const canManage = can(user?.role, "manageTraining");
  const panelRef = useDialogA11y(isOpen && !!employee, onClose);

  if (!employee) return null;

  const employeeCerts = certifications.filter(cert => cert.employeeId === employee.id);

  const expiringSoonCerts = employeeCerts.filter(cert => getCertificationStatus(cert) === 'Expiring Soon');
  const validCerts = employeeCerts.filter(cert => getCertificationStatus(cert) === 'Valid');
  const nonCompliantCerts = employeeCerts.filter(cert => {
    const status = getCertificationStatus(cert);
    return status === 'Expired' || status === 'Revoked' || status === 'Suspended';
  });
  const expiredCerts = nonCompliantCerts;

  const getStatusBadge = (cert: EmployeeCertification) => {
    const status = getCertificationStatus(cert);
    const config = getCertificationStatusConfig(status);
    
    const getIcon = () => {
      switch (status) {
        case 'Expired': return <XCircle className="w-3 h-3" />;
        case 'Expiring Soon': return <AlertCircle className="w-3 h-3" />;
        case 'Valid': return <CheckCircle className="w-3 h-3" />;
        case 'Revoked': return <Ban className="w-3 h-3" />;
        case 'Suspended': return <Pause className="w-3 h-3" />;
        default: return <CheckCircle className="w-3 h-3" />;
      }
    };
    
    return (
      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${config.bgColor} ${config.darkBgColor} ${config.textColor} ${config.darkTextColor}`}>
        {getIcon()}
        {config.label}
      </span>
    );
  };

  const getDaysUntilExpiry = (expiryDate: string) => {
    const days = daysUntil(expiryDate) ?? 0;
    if (days < 0) {
      return `${Math.abs(days)} days ago`;
    }
    return `${days} days`;
  };

  return (
    <>
      {/* Overlay */}
      <div
        className={`fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity z-40 ${
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-details-title"
        aria-hidden={!isOpen}
        className={`fixed top-0 right-0 h-full w-full md:w-[600px] bg-white dark:bg-muted shadow-2xl transform transition-transform duration-300 ease-out z-50 ${
          isOpen ? "translate-x-0" : "translate-x-full invisible"
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b-2 border-border dark:border-border bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800">
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <h2 id="employee-details-title" className="text-2xl font-bold text-foreground dark:text-white">
                  {employee.firstName} {employee.lastName}
                </h2>
                {localStatus === 'inactive' && (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-muted dark:bg-muted text-muted-foreground dark:text-muted-foreground">
                    Inactive
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-1 font-medium">
                {employee.role || 'No Role'} • {employee.employeeNumber}
              </p>
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="p-2 hover:bg-white/50 dark:hover:bg-muted rounded-lg transition-colors"
              data-testid="button-close-employee-details"
            >
              <X className="w-6 h-6 text-muted-foreground dark:text-muted-foreground" />
            </button>
          </div>

          {/* Status Toggle */}
          <div className="px-6 py-3 border-b border-border dark:border-border bg-muted dark:bg-muted/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {localStatus === 'active' ? (
                  <UserCheck className="w-4 h-4 text-green-600 dark:text-green-400" />
                ) : (
                  <UserX className="w-4 h-4 text-muted-foreground" />
                )}
                <span className="text-sm font-medium text-foreground dark:text-muted-foreground">
                  Employee Status
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className={`text-sm font-medium ${localStatus === 'active' ? 'text-green-600 dark:text-green-400' : 'text-muted-foreground'}`}>
                  {localStatus === 'active' ? 'Active' : 'Inactive'}
                </span>
                <Switch
                  checked={localStatus === 'active'}
                  onCheckedChange={(checked) => {
                    toggleStatusMutation.mutate(checked ? 'active' : 'inactive');
                  }}
                  disabled={toggleStatusMutation.isPending}
                  data-testid="switch-employee-status"
                />
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-3 gap-4 p-6 border-b border-border dark:border-border bg-muted dark:bg-muted/50">
            <div className="text-center">
              <div className="text-3xl font-black text-green-600 dark:text-green-400">
                {validCerts.length}
              </div>
              <div className="text-xs text-muted-foreground dark:text-muted-foreground mt-1 font-medium">Valid</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-black text-orange-600 dark:text-orange-400">
                {expiringSoonCerts.length}
              </div>
              <div className="text-xs text-muted-foreground dark:text-muted-foreground mt-1 font-medium">Expiring</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-black text-red-600 dark:text-red-400">
                {expiredCerts.length}
              </div>
              <div className="text-xs text-muted-foreground dark:text-muted-foreground mt-1 font-medium">Expired</div>
            </div>
          </div>

          {/* Action Buttons */}
          {canManage && (
          <div className="px-6 py-4 border-b border-border dark:border-border bg-white dark:bg-muted">
            {/* Desktop: Inline Buttons */}
            <div className="hidden md:flex gap-3">
              <button
                onClick={() => setIsEditModalOpen(true)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                data-testid="button-edit-employee"
              >
                <Edit className="w-4 h-4" />
                Edit
              </button>
              <button
                onClick={() => setIsSendReminderConfirmOpen(true)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors"
                data-testid="button-send-reminder"
              >
                <Mail className="w-4 h-4" />
                Send Reminder
              </button>
              <button
                onClick={() => setIsDeleteConfirmOpen(true)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
                data-testid="button-delete-employee"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            </div>

            {/* Mobile: Full-width Edit + Overflow Menu */}
            <div className="flex md:hidden gap-3">
              <button
                onClick={() => setIsEditModalOpen(true)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                data-testid="button-edit-employee-mobile"
              >
                <Edit className="w-4 h-4" />
                Edit
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="flex items-center justify-center p-3 bg-muted dark:bg-muted hover:bg-muted dark:hover:bg-muted text-foreground dark:text-muted-foreground rounded-lg transition-colors"
                    aria-label="More actions"
                    data-testid="button-more-actions"
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => setIsSendReminderConfirmOpen(true)} data-testid="menu-send-reminder">
                    <Mail className="w-4 h-4 mr-2" />
                    Send Reminder
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setIsDeleteConfirmOpen(true)} className="text-red-600 dark:text-red-400" data-testid="menu-delete-employee">
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete Employee
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          )}

          {/* Certifications List */}
          <div className="flex-1 overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-foreground dark:text-white">
                Certifications ({employeeCerts.length})
              </h3>
            </div>

            {employeeCerts.length === 0 ? (
              <div className="text-center py-12">
                <Award className="w-16 h-16 text-muted-foreground dark:text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground dark:text-muted-foreground font-medium">
                  No certifications on record
                </p>
                <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-2">
                  Add certifications to track compliance
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {employeeCerts
                  .sort((a, b) => (parseDateOnly(a.expiryDate)?.getTime() ?? 0) - (parseDateOnly(b.expiryDate)?.getTime() ?? 0))
                  .map((cert) => (
                    <div
                      key={cert.id}
                      className="border-2 border-border dark:border-border rounded-xl p-4 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                      data-testid={`certification-card-${cert.id}`}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <h4 className="font-bold text-foreground dark:text-white text-base">
                            {cert.certificationType.name}
                          </h4>
                          {cert.certificateNumber && (
                            <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-1">
                              #{cert.certificateNumber}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {getStatusBadge(cert)}
                          {canManage && (
                          <>
                          <button
                            onClick={() => setCertToEdit(cert)}
                            aria-label="Edit certification"
                            className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors group"
                            title="Edit certification"
                            data-testid={`button-edit-cert-${cert.id}`}
                          >
                            <Pencil className="w-4 h-4 text-muted-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                          </button>
                          <button
                            onClick={() => setCertToDelete(cert)}
                            aria-label="Remove certification"
                            className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors group"
                            title="Remove certification"
                            data-testid={`button-delete-cert-${cert.id}`}
                          >
                            <Trash2 className="w-4 h-4 text-muted-foreground group-hover:text-red-600 dark:group-hover:text-red-400" />
                          </button>
                          </>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 mt-3">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground dark:text-muted-foreground mb-1">
                            <Calendar className="w-3.5 h-3.5" />
                            <span className="font-medium">Issue Date</span>
                          </div>
                          <p className="text-sm font-semibold text-foreground dark:text-white">
                            {cert.issueDate}
                          </p>
                        </div>

                        <div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground dark:text-muted-foreground mb-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span className="font-medium">Expiry Date</span>
                          </div>
                          <p className="text-sm font-semibold">
                            <ExpiryDateDisplay date={cert.expiryDate} showDaysRemaining />
                          </p>
                        </div>
                      </div>

                      {cert.notes && (
                        <div className="mt-3 pt-3 border-t border-border dark:border-border">
                          <p className="text-xs text-muted-foreground dark:text-muted-foreground">
                            {cert.notes}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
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
                    Are you sure you want to remove <strong>{certToDelete.certificationType.name}</strong> from{" "}
                    <strong>{employee?.firstName} {employee?.lastName}</strong>?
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

      {/* Edit Employee Modal */}
      <EditEmployeeModal
        employee={employee}
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
      />

      {/* Delete Employee Confirmation */}
      <AlertDialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <Trash2 className="w-5 h-5" />
              Delete Employee
            </AlertDialogTitle>
            <AlertDialogDescription>
              <div className="space-y-2">
                <p>
                  Are you sure you want to delete <strong>{employee?.firstName} {employee?.lastName}</strong>?
                </p>
                <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                  This will permanently delete the employee and all {employeeCerts.length} certification records. This action cannot be undone.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete-employee">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteEmployeeMutation.mutate()}
              disabled={deleteEmployeeMutation.isPending}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
              data-testid="button-confirm-delete-employee"
            >
              {deleteEmployeeMutation.isPending ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                  Deleting...
                </>
              ) : (
                "Delete Employee"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Send Reminder Confirmation */}
      <AlertDialog open={isSendReminderConfirmOpen} onOpenChange={setIsSendReminderConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-green-600 dark:text-green-400">
              <Mail className="w-5 h-5" />
              Send Certification Reminder
            </AlertDialogTitle>
            <AlertDialogDescription>
              <div className="space-y-2">
                <p>
                  Send a certification status email to <strong>{employee?.firstName} {employee?.lastName}</strong>?
                </p>
                {employee?.email ? (
                  <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                    Email will be sent to: <strong>{employee.email}</strong>
                    <br />
                    CC: adam/alex jones
                  </p>
                ) : (
                  <p className="text-sm text-red-500 dark:text-red-400">
                    <strong>Warning:</strong> This employee has no email address on file.
                  </p>
                )}
                {(expiredCerts.length > 0 || expiringSoonCerts.length > 0) && (
                  <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                    The email will include:
                    {expiredCerts.length > 0 && ` ${expiredCerts.length} expired certification(s)`}
                    {expiredCerts.length > 0 && expiringSoonCerts.length > 0 && ' and'}
                    {expiringSoonCerts.length > 0 && ` ${expiringSoonCerts.length} expiring soon`}
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-send-reminder">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => sendReminderMutation.mutate()}
              disabled={sendReminderMutation.isPending || !employee?.email}
              className="bg-green-600 hover:bg-green-700 focus:ring-green-600"
              data-testid="button-confirm-send-reminder"
            >
              {sendReminderMutation.isPending ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                  Sending...
                </>
              ) : (
                "Send Reminder"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Certification Modal */}
      <EditEmployeeCertificationModal
        certification={certToEdit}
        isOpen={!!certToEdit}
        onClose={() => setCertToEdit(null)}
      />
    </>
  );
}
