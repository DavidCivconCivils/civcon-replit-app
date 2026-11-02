import { useState } from "react";
import { useCompanies } from "@/hooks/useCompanies";

/** The active company's logo (as on its PDFs); its name instead when it has none. */
export function CompanyLogo({ className }: { className?: string }) {
  const { activeCompanyId, activeCompany } = useCompanies();
  const [failedFor, setFailedFor] = useState<number | null>(null);
  if (!activeCompanyId) return null;
  if (failedFor === activeCompanyId) {
    return <span className="text-sm font-semibold uppercase text-primary">{activeCompany?.name}</span>;
  }
  return (
    <img
      src={`/api/company-logo?c=${activeCompanyId}`}
      alt={activeCompany ? `${activeCompany.name} logo` : "Company logo"}
      className={className}
      onError={() => setFailedFor(activeCompanyId)}
    />
  );
}
