// One place that works out the training figures shown in the header, dashboard and side panes.
// Only active employees (and their certificates) count towards anything here.
import { getCertificationStatus, type CertificationStatus } from "@/lib/utils";
import { missingRequiredTypes } from "@shared/expiry";
import type { CertificationType, Employee, EmployeeCertification } from "./trainingTypes";

export const isOverdueStatus = (status: CertificationStatus) =>
  status === "Expired" || status === "Revoked" || status === "Suspended";

export type CertWithStatus = { cert: EmployeeCertification; status: CertificationStatus };
export type MissingRow = { employee: Employee; type: CertificationType };

export function computeTrainingStats(
  employees: Employee[],
  certifications: EmployeeCertification[],
  certificationTypes: CertificationType[],
) {
  const activeEmployees = employees.filter(emp => emp.status === "active");
  const activeIds = new Set(activeEmployees.map(emp => emp.id));
  const activeCertifications = certifications.filter(cert => activeIds.has(cert.employeeId));
  const withStatus: CertWithStatus[] = activeCertifications.map(cert => ({ cert, status: getCertificationStatus(cert) }));

  const overdueCount = withStatus.filter(x => isOverdueStatus(x.status)).length;
  const soonCount = withStatus.filter(x => x.status === "Expiring Soon").length;
  const validCount = withStatus.filter(x => x.status === "Valid").length;
  const inDateCount = withStatus.length - overdueCount;
  const inDatePct = withStatus.length === 0 ? null : Math.round((inDateCount / withStatus.length) * 100);

  // Everything that needs action, most urgent first.
  const attention = withStatus
    .filter(x => isOverdueStatus(x.status) || x.status === "Expiring Soon")
    .sort((a, b) => new Date(a.cert.expiryDate).getTime() - new Date(b.cert.expiryDate).getTime());

  // Required certification types an active employee holds no certificate for at all.
  const hasRequiredTypes = certificationTypes.some(t => t.isRequired);
  const missingRows: MissingRow[] = activeEmployees.flatMap(employee =>
    missingRequiredTypes(activeCertifications.filter(c => c.employeeId === employee.id), certificationTypes)
      .map(type => ({ employee, type })),
  );

  // Share of certificates in date per certification type, weakest first.
  const coverage = certificationTypes
    .map(type => {
      const certs = withStatus.filter(x => x.cert.certificationTypeId === type.id);
      return { type, total: certs.length, ok: certs.filter(x => !isOverdueStatus(x.status)).length };
    })
    .filter(c => c.total > 0)
    .sort((a, b) => a.ok / a.total - b.ok / b.total || b.total - a.total)
    .slice(0, 6);

  const firstAttentionEmployeeId =
    attention[0]?.cert.employeeId ?? missingRows[0]?.employee.id ?? activeEmployees[0]?.id ?? null;

  return {
    activeEmployees,
    withStatus,
    overdueCount,
    soonCount,
    validCount,
    inDateCount,
    inDatePct,
    attention,
    hasRequiredTypes,
    missingRows,
    coverage,
    firstAttentionEmployeeId,
  };
}

export type TrainingStats = ReturnType<typeof computeTrainingStats>;
