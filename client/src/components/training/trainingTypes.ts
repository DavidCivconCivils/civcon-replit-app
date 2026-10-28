export type Employee = {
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

export type CertificationType = {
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

export type EmployeeCertification = {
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

export type ActiveView = "dashboard" | "employees" | "certifications";
