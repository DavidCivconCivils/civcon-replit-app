import { AlertCircle, Ban, Calendar, CheckCircle, Clock, Pause, Pencil, Trash2, XCircle } from "lucide-react";
import { getCertificationStatus, getCertificationStatusConfig } from "@/lib/utils";
import { ExpiryDateDisplay } from "./ExpiryDateDisplay";
import type { EmployeeCertification } from "./trainingTypes";

export function CertificationStatusBadge({ cert }: { cert: { status: string; expiryDate: string } }) {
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
}

export function EmployeeCertificationCard({ cert, canManage, onEdit, onDelete }: {
  cert: EmployeeCertification;
  canManage: boolean;
  onEdit: (cert: EmployeeCertification) => void;
  onDelete: (cert: EmployeeCertification) => void;
}) {
  return (
    <div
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
          <CertificationStatusBadge cert={cert} />
          {canManage && (
          <>
          <button
            onClick={() => onEdit(cert)}
            aria-label="Edit certification"
            className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors group"
            title="Edit certification"
            data-testid={`button-edit-cert-${cert.id}`}
          >
            <Pencil className="w-4 h-4 text-muted-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400" />
          </button>
          <button
            onClick={() => onDelete(cert)}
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
  );
}
