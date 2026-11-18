import { useState, type ReactNode } from "react";
import { Search, Award } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import CertificationActions from "./CertificationTypeActions";
import { EmptyState } from "./TrainingDashboardView";
import type { CertificationType, EmployeeCertification } from "./trainingTypes";

export function CertificationsView({ certificationTypes, certifications: allCertifications, showInactive, setShowInactive, onCertTypeClick, onEditCertType, selectedTypeId, detail }: {
  certificationTypes: CertificationType[];
  certifications: EmployeeCertification[];
  showInactive: boolean;
  setShowInactive: (show: boolean) => void;
  onCertTypeClick: (certType: CertificationType) => void;
  onEditCertType?: (certType: CertificationType) => void;
  selectedTypeId?: number | null;
  /** Inline certification panel shown beside the list (wide screens only). */
  detail?: ReactNode;
}) {
  const [searchTerm, setSearchTerm] = useState("");

  // Employee counts leave out inactive employees unless "Show inactive" is on.
  const inactiveCount = new Set(allCertifications.filter(c => c.employee?.status !== "active").map(c => c.employeeId)).size;
  const certifications = showInactive ? allCertifications : allCertifications.filter(c => c.employee?.status === "active");

  // Calculate employee counts for each certification type
  const certTypesWithCounts = certificationTypes.map(certType => {
    const certsForType = certifications.filter(c => c.certificationTypeId === certType.id);
    const uniqueEmployees = new Set(certsForType.map(c => c.employeeId));
    return {
      ...certType,
      employeeCount: uniqueEmployees.size
    };
  });

  // Group certifications by scheme
  const groupedByScheme = certTypesWithCounts.reduce((acc, certType) => {
    const scheme = certType.scheme || 'Other';
    if (!acc[scheme]) {
      acc[scheme] = [];
    }
    acc[scheme].push(certType);
    return acc;
  }, {} as Record<string, Array<CertificationType & { employeeCount: number }>>);

  // Calculate total employees per scheme
  const schemeData = Object.entries(groupedByScheme).map(([scheme, certTypes]) => {
    const allEmployeeIds = new Set<number>();
    certTypes.forEach(certType => {
      const certsForType = certifications.filter(c => c.certificationTypeId === certType.id);
      certsForType.forEach(cert => allEmployeeIds.add(cert.employeeId));
    });
    
    return {
      scheme,
      certTypes,
      totalEmployees: allEmployeeIds.size,
      totalTypes: certTypes.length
    };
  });

  // Apply search filter and recalculate totals
  const filteredSchemeData = schemeData.map(schemeGroup => {
    const filteredCertTypes = schemeGroup.certTypes.filter(cert =>
      cert.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (cert.category && cert.category.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (cert.variant && cert.variant.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (cert.scheme && cert.scheme.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    // Recalculate employee count based on filtered certifications
    const filteredEmployeeIds = new Set<number>();
    filteredCertTypes.forEach(certType => {
      const certsForType = certifications.filter(c => c.certificationTypeId === certType.id);
      certsForType.forEach(cert => filteredEmployeeIds.add(cert.employeeId));
    });

    return {
      scheme: schemeGroup.scheme,
      certTypes: filteredCertTypes,
      totalEmployees: filteredEmployeeIds.size,
      totalTypes: filteredCertTypes.length
    };
  }).filter(schemeGroup => schemeGroup.certTypes.length > 0);

  const hasResults = filteredSchemeData.length > 0;

  const list = (
    <div className="space-y-4">
      <div className="glass-panel p-4 md:p-6">
        <div className="flex flex-col md:flex-row gap-4 md:items-center md:justify-between mb-6">
          <h2 className="text-2xl font-bold text-foreground dark:text-white">
            Certification Schemes ({filteredSchemeData.length}{searchTerm && filteredSchemeData.length !== schemeData.length ? ` of ${schemeData.length}` : ''})
          </h2>
          
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search schemes, categories, variants..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border-2 border-border dark:border-border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-muted dark:text-white"
              data-testid="input-search-certifications"
            />
          </div>
          {inactiveCount > 0 && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                data-testid="toggle-show-inactive-certifications"
              />
              Show inactive employees ({inactiveCount})
            </label>
          )}
        </div>

        {!hasResults ? (
          <EmptyState
            icon="🏆"
            title="No certifications found"
            description={searchTerm ? "No certifications match your search." : "Start by adding certification types to track employee training and compliance."}
            actionLabel={searchTerm ? "Clear Search" : undefined}
            onAction={searchTerm ? () => setSearchTerm("") : undefined}
          />
        ) : (
          <Accordion type="multiple" className="space-y-4">
            {filteredSchemeData.map((schemeGroup) => (
              <AccordionItem
                key={schemeGroup.scheme}
                value={schemeGroup.scheme}
                className="border border-border rounded-xl overflow-hidden bg-background/50"
                data-testid={`accordion-scheme-${schemeGroup.scheme}`}
              >
                <AccordionTrigger className="px-6 py-4 hover:bg-muted dark:hover:bg-muted/50 [&[data-state=open]]:bg-blue-50 dark:[&[data-state=open]]:bg-blue-900/20">
                  <div className="flex items-center justify-between w-full pr-4">
                    <div className="flex items-center gap-4">
                      <Award className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                      <div className="text-left">
                        <h3 className="text-lg font-bold text-foreground dark:text-white">
                          {schemeGroup.scheme}
                        </h3>
                        <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                          {schemeGroup.totalTypes} certification type{schemeGroup.totalTypes !== 1 ? 's' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-6">
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground dark:text-muted-foreground">Total Employees</p>
                        <p className="text-2xl font-black text-foreground dark:text-white">
                          {schemeGroup.totalEmployees}
                        </p>
                      </div>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-4">
                  <div className="pt-2">
                    {/* Desktop Table View */}
                    <div className="hidden md:block table-container-responsive overflow-x-auto">
                      <table className="w-full min-w-[640px]">
                        <thead className="bg-muted dark:bg-muted border-b border-border dark:border-border">
                          <tr>
                            <th className="sticky left-0 z-10 bg-muted dark:bg-muted text-left px-4 py-3 text-xs font-bold text-foreground dark:text-muted-foreground uppercase tracking-wider min-w-[160px]">Category</th>
                            <th className="text-left px-4 py-3 text-xs font-bold text-foreground dark:text-muted-foreground uppercase tracking-wider min-w-[140px]">Variant</th>
                            <th className="text-center px-4 py-3 text-xs font-bold text-foreground dark:text-muted-foreground uppercase tracking-wider min-w-[110px]">Validity</th>
                            <th className="text-center px-4 py-3 text-xs font-bold text-foreground dark:text-muted-foreground uppercase tracking-wider min-w-[110px]">Employees</th>
                            <th className="text-right px-4 py-3 text-xs font-bold text-foreground dark:text-muted-foreground uppercase tracking-wider min-w-[100px]">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {schemeGroup.certTypes.map((certType) => (
                            <tr
                              key={certType.id}
                              className={`group border-b border-border hover:bg-primary/10 cursor-pointer ${selectedTypeId === certType.id ? "bg-primary/10" : ""}`}
                              onClick={() => onCertTypeClick(certType)}
                              data-testid={`certification-row-${certType.id}`}
                            >
                              <td className={`sticky left-0 z-10 px-4 py-3 min-w-[160px] ${selectedTypeId === certType.id ? "bg-blue-50 dark:bg-slate-800" : "bg-white dark:bg-muted"} group-hover:bg-blue-50 dark:group-hover:bg-slate-800`}>
                                <p className="font-semibold text-foreground dark:text-white">
                                  {certType.category || '-'}
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <p className="text-foreground dark:text-muted-foreground">
                                  {certType.variant || '-'}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-center text-foreground dark:text-white font-medium">
                                {certType.validityPeriodMonths ? `${certType.validityPeriodMonths} months` : '-'}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span className="text-xl font-black text-foreground dark:text-white">
                                  {certType.employeeCount}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                {onEditCertType && <CertificationActions certType={certType} onEdit={() => onEditCertType(certType)} />}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Card View */}
                    <div className="md:hidden space-y-3">
                      {schemeGroup.certTypes.map((certType) => (
                        <div
                          key={certType.id}
                          className="bg-white dark:bg-muted border border-border dark:border-border rounded-lg p-4 hover:border-blue-500 dark:hover:border-blue-500 cursor-pointer"
                          onClick={() => onCertTypeClick(certType)}
                          data-testid={`certification-card-${certType.id}`}
                        >
                          <div className="flex justify-between items-start mb-2">
                            <div className="flex-1">
                              <p className="font-semibold text-foreground dark:text-white">
                                {certType.category || 'Uncategorized'}
                              </p>
                              {certType.variant && (
                                <p className="text-sm text-muted-foreground dark:text-muted-foreground">
                                  {certType.variant}
                                </p>
                              )}
                            </div>
                            <div onClick={(e) => e.stopPropagation()}>
                              {onEditCertType && <CertificationActions certType={certType} onEdit={() => onEditCertType(certType)} />}
                            </div>
                          </div>
                          <div className="flex justify-between items-center pt-2 border-t border-border dark:border-border">
                            <div>
                              <p className="text-xs text-muted-foreground dark:text-muted-foreground">Validity</p>
                              <p className="font-semibold text-foreground dark:text-white">
                                {certType.validityPeriodMonths ? `${certType.validityPeriodMonths} months` : '-'}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-muted-foreground dark:text-muted-foreground">Employees</p>
                              <p className="text-xl font-black text-foreground dark:text-white">
                                {certType.employeeCount}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </div>
  );

  if (!detail) return list;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(380px,440px)] items-start gap-4">
      {list}
      <div className="min-w-0">{detail}</div>
    </div>
  );
}
