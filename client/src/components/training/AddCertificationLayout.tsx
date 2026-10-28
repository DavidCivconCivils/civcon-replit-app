import { X, Plus, CheckCircle } from "lucide-react";

export function AddCertificationHeader({ isEmployeeLocked, employeeInput, addedCount, lastAddedCertName, duplicateError, onClose }: {
  isEmployeeLocked: boolean;
  employeeInput: string;
  addedCount: number;
  lastAddedCertName: string;
  duplicateError?: string;
  onClose: () => void;
}) {
  return (
    <div className="sticky top-0 bg-white dark:bg-muted border-b border-border dark:border-border px-8 py-6 rounded-t-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h2 id="add-certification-title" className="text-2xl font-bold text-foreground dark:text-white">Add Certification</h2>
          <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-1">
            {isEmployeeLocked 
              ? `Adding certifications for ${employeeInput}` 
              : "Assign a UK Construction certification to an employee"
            }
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
      
      {addedCount > 0 && (
        <div className="mt-4 flex items-center gap-2 p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl">
          <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0" />
          <span className="text-sm text-green-800 dark:text-green-300">
            <span className="font-semibold">{addedCount}</span> certification{addedCount > 1 ? 's' : ''} added
            {lastAddedCertName && <span className="text-green-600 dark:text-green-400"> (last: {lastAddedCertName})</span>}
          </span>
        </div>
      )}
      
      {duplicateError && (
        <div className="mt-4 flex items-start gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
          <X className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <span className="text-sm text-red-800 dark:text-red-300">
            {duplicateError}
          </span>
        </div>
      )}
    </div>
  );
}

export function AddCertificationFooter({ addedCount, isSubmitting, onCancel, onSubmit }: {
  addedCount: number;
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (e: React.MouseEvent, addAnother: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-3 mt-8 pt-6 border-t border-border dark:border-border">
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 px-6 py-3 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:bg-muted dark:hover:bg-muted rounded-xl font-semibold"
          data-testid="button-cancel"
        >
          {addedCount > 0 ? "Done" : "Cancel"}
        </button>
        <button
          type="button"
          onClick={(e) => onSubmit(e, false)}
          disabled={isSubmitting}
          className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          data-testid="button-submit"
        >
          {isSubmitting ? "Adding..." : "Save & Close"}
        </button>
      </div>
      <button
        type="button"
        onClick={(e) => onSubmit(e, true)}
        disabled={isSubmitting}
        className="w-full px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl font-semibold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        data-testid="button-add-another"
      >
        <Plus className="w-5 h-5" />
        {isSubmitting ? "Adding..." : "Save & Add Another"}
      </button>
      <p className="text-xs text-center text-muted-foreground dark:text-muted-foreground">
        Use "Save & Add Another" to quickly add multiple certifications for the same employee
      </p>
    </div>
  );
}
