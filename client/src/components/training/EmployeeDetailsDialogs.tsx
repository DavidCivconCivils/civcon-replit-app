import { Mail, Trash2 } from "lucide-react";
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
import type { Employee, EmployeeCertification } from "./trainingTypes";

export function RemoveCertificationDialog({ certToDelete, employee, onCancel, onConfirm, isPending }: {
  certToDelete: EmployeeCertification | null;
  employee: Employee | null;
  onCancel: () => void;
  onConfirm: () => void;
  isPending: boolean;
}) {
  return (
    <AlertDialog open={!!certToDelete} onOpenChange={(open) => !open && onCancel()}>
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
            onClick={onConfirm}
            disabled={isPending}
            className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
            data-testid="button-confirm-delete"
          >
            {isPending ? (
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
  );
}

export function DeleteEmployeeDialog({ open, onOpenChange, employee, certificationCount, onConfirm, isPending }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  certificationCount: number;
  onConfirm: () => void;
  isPending: boolean;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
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
                This will permanently delete the employee and all {certificationCount} certification records. This action cannot be undone.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-cancel-delete-employee">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={isPending}
            className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
            data-testid="button-confirm-delete-employee"
          >
            {isPending ? (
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
  );
}

export function SendReminderDialog({ open, onOpenChange, employee, expiredCount, expiringSoonCount, onConfirm, isPending }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  expiredCount: number;
  expiringSoonCount: number;
  onConfirm: () => void;
  isPending: boolean;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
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
              {(expiredCount > 0 || expiringSoonCount > 0) && (
                <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                  The email will include:
                  {expiredCount > 0 && ` ${expiredCount} expired certification(s)`}
                  {expiredCount > 0 && expiringSoonCount > 0 && ' and'}
                  {expiringSoonCount > 0 && ` ${expiringSoonCount} expiring soon`}
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-cancel-send-reminder">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={isPending || !employee?.email}
            className="bg-green-600 hover:bg-green-700 focus:ring-green-600"
            data-testid="button-confirm-send-reminder"
          >
            {isPending ? (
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
  );
}
