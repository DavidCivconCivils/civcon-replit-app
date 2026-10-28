import { AlertTriangle, CheckCircle, Clock } from "lucide-react";
import { Subcontractor } from "@shared/schema";
import { daysUntil } from "@/lib/utils";

export const getExpiryStatus = (expiryDate: string | null) => {
  if (!expiryDate) return { status: 'unknown', daysUntilExpiry: null };
  
  const diffDays = daysUntil(expiryDate);
  if (diffDays === null) return { status: 'unknown', daysUntilExpiry: null };
  
  if (diffDays < 0) return { status: 'expired', daysUntilExpiry: diffDays };
  if (diffDays <= 30) return { status: 'expiring', daysUntilExpiry: diffDays };
  return { status: 'valid', daysUntilExpiry: diffDays };
};

export const getStatusIcon = (status: string) => {
  switch (status) {
    case 'expired':
      return <AlertTriangle className="h-4 w-4 text-red-500" />;
    case 'expiring':
      return <Clock className="h-4 w-4 text-yellow-500" />;
    case 'valid':
      return <CheckCircle className="h-4 w-4 text-green-500" />;
    default:
      return <AlertTriangle className="h-4 w-4 text-muted-foreground" />;
  }
};

export function getInsuranceStatuses(subcontractor: Subcontractor) {
  const publicStatus = getExpiryStatus(subcontractor.publicLiabilityExpiryDate ? subcontractor.publicLiabilityExpiryDate.toString() : null);
  const employerStatus = getExpiryStatus(subcontractor.employerLiabilityExpiryDate ? subcontractor.employerLiabilityExpiryDate.toString() : null);
  // Use the worst status between the two insurances
  const insuranceStatus = publicStatus.status === 'expired' || employerStatus.status === 'expired' ? 
    (publicStatus.status === 'expired' ? publicStatus : employerStatus) :
    publicStatus.status === 'expiring' || employerStatus.status === 'expiring' ? 
    (publicStatus.status === 'expiring' ? publicStatus : employerStatus) : publicStatus;
  const label = publicStatus.status === 'expired' || employerStatus.status === 'expired' ? 'EXPIRED' :
    publicStatus.status === 'expiring' || employerStatus.status === 'expiring' ? 'EXPIRING' : 'VALID';
  return { publicStatus, employerStatus, insuranceStatus, label };
}

export function isInsuranceExpiringOrExpired(subcontractor: Subcontractor) {
  const { publicStatus, employerStatus } = getInsuranceStatuses(subcontractor);
  return publicStatus.status === 'expiring' || publicStatus.status === 'expired' || 
         employerStatus.status === 'expiring' || employerStatus.status === 'expired';
}
