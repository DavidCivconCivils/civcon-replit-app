import { addMonths } from "date-fns";
import { parseDateOnly, toDateOnlyString } from "@/lib/utils";
import { CERTIFICATION_SCHEMES, CERTIFICATION_CATEGORIES } from "@shared/certificationConstants";

// addMonths clamps to the month's last day (31 Jan + 1 month = 28/29 Feb).
export function expiryFromIssue(issueDate: string, months: string | number | null | undefined): string | null {
  const issue = parseDateOnly(issueDate);
  const count = Number(months);
  if (!issue || !Number.isFinite(count) || count <= 0) return null;
  return toDateOnlyString(addMonths(issue, count));
}

export type Employee = {
  id: number;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  role: string;
  status: string;
};

export type CertificationType = {
  id: number;
  scheme: string | null;
  category: string | null;
  variant: string | null;
  name: string;
  description: string | null;
  validityPeriodMonths: number | null;
};

export type EmployeeCertification = {
  id: number;
  employeeId: number;
  certificationTypeId: number;
  certificationType: CertificationType;
};

export type AddCertificationFormData = {
  employeeId: string;
  scheme: string;
  category: string;
  variant: string;
  certificateNumber: string;
  issueDate: string;
  expiryDate: string;
  status: string;
  documentUrl: string;
  notes: string;
  validityPeriodMonths: string;
};

export function emptyAddCertificationForm(): AddCertificationFormData {
  return {
    employeeId: "",
    scheme: "",
    category: "",
    variant: "",
    certificateNumber: "",
    issueDate: "",
    expiryDate: "",
    status: "valid",
    documentUrl: "",
    notes: "",
    validityPeriodMonths: ""
  };
}

export function filterActiveEmployees(employees: Employee[], employeeInput: string): Employee[] {
  return employees
    .filter(e => e.status === "active")
    .filter(emp => {
      const searchText = employeeInput.toLowerCase();
      const fullName = `${emp.firstName} ${emp.lastName}`.toLowerCase();
      const empNum = (emp.employeeNumber ?? "").toLowerCase();
      const role = (emp.role ?? "").toLowerCase();
      return fullName.includes(searchText) || empNum.includes(searchText) || role.includes(searchText);
    });
}

export function getAllSchemes(certificationTypes: CertificationType[]): string[] {
  const customSchemes = certificationTypes
    .filter(ct => ct.scheme && !CERTIFICATION_SCHEMES.some(s => s.toLowerCase() === ct.scheme?.toLowerCase()))
    .map(ct => ct.scheme!)
    .filter((scheme, index, arr) => arr.indexOf(scheme) === index);
  return [...CERTIFICATION_SCHEMES, ...customSchemes];
}

export function getAvailableCategories(scheme: string, certificationTypes: CertificationType[]): string[] {
  if (!scheme) return [];
  const predefinedCategories = CERTIFICATION_CATEGORIES[scheme] || [];
  const customCategories = certificationTypes
    .filter(ct => ct.scheme?.toLowerCase() === scheme.toLowerCase() && ct.category)
    .map(ct => ct.category!)
    .filter(cat => !predefinedCategories.some(p => p.toLowerCase() === cat.toLowerCase()));
  const uniqueCustomCategories = [...new Set(customCategories)];
  return [...predefinedCategories, ...uniqueCustomCategories];
}

export function hasDuplicateCertification(
  existingCertifications: EmployeeCertification[],
  employeeId: number,
  effectiveScheme: string,
  effectiveCategory: string,
  effectiveVariant: string | null,
): boolean {
  return existingCertifications.some(cert => {
    if (cert.employeeId !== employeeId) return false;
    
    const certScheme = cert.certificationType?.scheme?.toLowerCase() || "";
    const certCategory = cert.certificationType?.category?.toLowerCase() || "";
    const certVariant = cert.certificationType?.variant?.toLowerCase() || "";
    
    const matchesScheme = certScheme === effectiveScheme.toLowerCase();
    const matchesCategory = certCategory === effectiveCategory.toLowerCase();
    const matchesVariant = effectiveVariant 
      ? certVariant === effectiveVariant.toLowerCase()
      : certVariant === "";
    
    return matchesScheme && matchesCategory && matchesVariant;
  });
}
