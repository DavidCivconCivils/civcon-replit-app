import { X, Award, UserCheck, UserX } from "lucide-react";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { daysUntil, getCertificationStatus, parseDateOnly } from "@/lib/utils";
import EditEmployeeModal from "./EditEmployeeModal";
import EditEmployeeCertificationModal from "./EditEmployeeCertificationModal";
import { Switch } from "@/components/ui/switch";
import { EmployeeActionButtons } from "./EmployeeActionButtons";
import { EmployeeCertificationCard } from "./EmployeeCertificationCard";
import { DeleteEmployeeDialog, RemoveCertificationDialog, SendReminderDialog } from "./EmployeeDetailsDialogs";
import type { Employee, EmployeeCertification } from "./trainingTypes";

interface EmployeeDetailsPanelProps {
  employee: Employee | null;
  certifications: EmployeeCertification[];
  isOpen: boolean;
  onClose: () => void;
  /** Render in the page flow (wide screens) instead of as a slide-over drawer. */
  inline?: boolean;
}

export default function EmployeeDetailsPanel({
  employee,
  certifications,
  isOpen,
  onClose,
  inline = false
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
  const { can } = usePermissions();
  const canManage = can("training.manage");
  const canSendReminders = can("training.send_reminders");
  const panelRef = useDialogA11y(isOpen && !!employee && !inline, onClose);
  const titleId = inline ? "employee-details-title-inline" : "employee-details-title";

  if (!employee) return null;

  const employeeCerts = certifications.filter(cert => cert.employeeId === employee.id);

  const expiringSoonCerts = employeeCerts.filter(cert => getCertificationStatus(cert) === 'Expiring Soon');
  const validCerts = employeeCerts.filter(cert => getCertificationStatus(cert) === 'Valid');
  const nonCompliantCerts = employeeCerts.filter(cert => {
    const status = getCertificationStatus(cert);
    return status === 'Expired' || status === 'Revoked' || status === 'Suspended';
  });
  const expiredCerts = nonCompliantCerts;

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
      {!inline && (
        <div
          className={`fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity z-40 ${
            isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
          onClick={onClose}
        />
      )}

      {/* Panel */}
      <div
        ref={panelRef}
        role={inline ? undefined : "dialog"}
        aria-modal={inline ? undefined : true}
        aria-labelledby={titleId}
        aria-hidden={inline ? undefined : !isOpen}
        className={inline
          ? "glass-panel overflow-hidden"
          : `fixed top-0 right-0 h-full w-full md:w-[600px] bg-white dark:bg-muted shadow-2xl transform transition-transform duration-300 ease-out z-50 ${
              isOpen ? "translate-x-0" : "translate-x-full invisible"
            }`}
      >
        <div className={inline ? "flex flex-col" : "flex flex-col h-full"}>
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b-2 border-border dark:border-border bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800">
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <h2 id={titleId} className="text-2xl font-bold text-foreground dark:text-white">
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
            {!inline && (
              <button
                onClick={onClose}
                aria-label="Close"
                className="p-2 hover:bg-white/50 dark:hover:bg-muted rounded-lg transition-colors"
                data-testid="button-close-employee-details"
              >
                <X className="w-6 h-6 text-muted-foreground dark:text-muted-foreground" />
              </button>
            )}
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
          {(canManage || canSendReminders) && (
            <EmployeeActionButtons
              onEdit={canManage ? () => setIsEditModalOpen(true) : undefined}
              onSendReminder={canSendReminders && localStatus === 'active' ? () => setIsSendReminderConfirmOpen(true) : undefined}
              onDelete={canManage ? () => setIsDeleteConfirmOpen(true) : undefined}
            />
          )}

          {/* Certifications List */}
          <div className={inline ? "p-5" : "flex-1 overflow-y-auto p-6"}>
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
                    <EmployeeCertificationCard
                      key={cert.id}
                      cert={cert}
                      canManage={canManage}
                      onEdit={setCertToEdit}
                      onDelete={setCertToDelete}
                    />
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <RemoveCertificationDialog
        certToDelete={certToDelete}
        employee={employee}
        onCancel={() => setCertToDelete(null)}
        onConfirm={handleDeleteConfirm}
        isPending={deleteMutation.isPending}
      />

      {/* Edit Employee Modal */}
      <EditEmployeeModal
        employee={employee}
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
      />

      {/* Delete Employee Confirmation */}
      <DeleteEmployeeDialog
        open={isDeleteConfirmOpen}
        onOpenChange={setIsDeleteConfirmOpen}
        employee={employee}
        certificationCount={employeeCerts.length}
        onConfirm={() => deleteEmployeeMutation.mutate()}
        isPending={deleteEmployeeMutation.isPending}
      />

      {/* Send Reminder Confirmation */}
      <SendReminderDialog
        open={isSendReminderConfirmOpen}
        onOpenChange={setIsSendReminderConfirmOpen}
        employee={employee}
        expiredCount={expiredCerts.length}
        expiringSoonCount={expiringSoonCerts.length}
        onConfirm={() => sendReminderMutation.mutate()}
        isPending={sendReminderMutation.isPending}
      />

      {/* Edit Certification Modal */}
      <EditEmployeeCertificationModal
        certification={certToEdit}
        isOpen={!!certToEdit}
        onClose={() => setCertToEdit(null)}
      />
    </>
  );
}
