import { X, Calendar, User, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

type CertificationType = {
  id: number;
  name: string;
  description: string | null;
  category: string | null;
  validityPeriodMonths: number | null;
  isRequired: boolean;
  sortOrder: number;
};

type Employee = {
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

type EmployeeCertificationWithEmployee = {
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
};

type CertificationDetailsPanelProps = {
  certificationType: CertificationType | null;
  isOpen: boolean;
  onClose: () => void;
};

export default function CertificationDetailsPanel({
  certificationType,
  isOpen,
  onClose
}: CertificationDetailsPanelProps) {
  const { data: employeeCertifications = [] } = useQuery<EmployeeCertificationWithEmployee[]>({
    queryKey: ["/api/training/certification-types", certificationType?.id, "employees"],
    enabled: !!certificationType?.id && isOpen,
  });

  if (!isOpen || !certificationType) return null;

  // Normalize to start-of-day to avoid time-of-day comparison issues
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const thirtyDaysFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

  const expiredCerts = employeeCertifications.filter(cert => {
    const expiryDate = new Date(cert.expiryDate);
    expiryDate.setHours(0, 0, 0, 0);
    return expiryDate < today;
  });
  
  const expiringSoonCerts = employeeCertifications.filter(cert => {
    const expiryDate = new Date(cert.expiryDate);
    expiryDate.setHours(0, 0, 0, 0);
    return expiryDate >= today && expiryDate <= thirtyDaysFromNow;
  });
  
  const validCerts = employeeCertifications.filter(cert => {
    const expiryDate = new Date(cert.expiryDate);
    expiryDate.setHours(0, 0, 0, 0);
    return expiryDate > thirtyDaysFromNow;
  });

  const getStatusBadge = (cert: EmployeeCertificationWithEmployee) => {
    const expiryDate = new Date(cert.expiryDate);
    expiryDate.setHours(0, 0, 0, 0);
    
    if (expiryDate < today) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400">
          <XCircle className="w-3 h-3" />
          Expired
        </span>
      );
    }
    
    if (expiryDate <= thirtyDaysFromNow) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400">
          <AlertCircle className="w-3 h-3" />
          Expiring Soon
        </span>
      );
    }
    
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">
        <CheckCircle className="w-3 h-3" />
        Valid
      </span>
    );
  };

  return (
    <>
      <div 
        className="fixed inset-0 bg-black/50 z-40"
        onClick={onClose}
      />
      
      <div className="fixed top-0 right-0 h-full w-full md:w-[500px] bg-white dark:bg-gray-800 shadow-2xl z-50 overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-blue-700 dark:from-blue-700 dark:to-blue-800 p-6 z-10">
          <div className="flex justify-between items-start">
            <div className="flex-1 pr-4">
              <h2 className="text-2xl font-bold text-white mb-1 line-clamp-2">
                {certificationType.name}
              </h2>
              <div className="flex flex-wrap gap-2 mt-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-green-500 text-white">
                  <CheckCircle className="w-3 h-3" />
                  Valid: {validCerts.length}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-orange-500 text-white">
                  <AlertCircle className="w-3 h-3" />
                  Expiring: {expiringSoonCerts.length}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-red-500 text-white">
                  <XCircle className="w-3 h-3" />
                  Expired: {expiredCerts.length}
                </span>
              </div>
            </div>
            
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors flex-shrink-0"
              data-testid="button-close-cert-details"
            >
              <X className="w-6 h-6 text-white" />
            </button>
          </div>
        </div>

        <div className="p-6">
          {certificationType.description && (
            <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
              <p className="text-sm text-gray-700 dark:text-gray-300">{certificationType.description}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 mb-6">
            {certificationType.category && (
              <div className="p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Category</p>
                <p className="font-semibold text-gray-900 dark:text-white">{certificationType.category}</p>
              </div>
            )}
            {certificationType.validityPeriodMonths && (
              <div className="p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Validity Period</p>
                <p className="font-semibold text-gray-900 dark:text-white">{certificationType.validityPeriodMonths} months</p>
              </div>
            )}
          </div>

          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Employees ({employeeCertifications.length})
            </h3>
          </div>

          {employeeCertifications.length === 0 ? (
            <div className="text-center py-12 px-4">
              <User className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
              <p className="text-gray-500 dark:text-gray-400 font-medium">
                No employees have this certification yet
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {employeeCertifications.map((cert) => {
                // Safety check: ensure employee object exists
                if (!cert.employee) {
                  console.warn(`Certification ${cert.id} is missing employee data`);
                  return null;
                }
                
                return (
                  <div
                    key={cert.id}
                    className="bg-white dark:bg-gray-900 border-2 border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:border-blue-500 dark:hover:border-blue-500 transition-colors"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {cert.employee.firstName} {cert.employee.lastName}
                        </p>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          {cert.employee.role}
                        </p>
                      </div>
                      {getStatusBadge(cert)}
                    </div>

                  <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Issue Date</p>
                      <p className="text-sm font-medium text-gray-900 dark:text-white flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(cert.issueDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Expiry Date</p>
                      <p className="text-sm font-medium text-gray-900 dark:text-white flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(cert.expiryDate).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {cert.certificateNumber && (
                    <div className="mt-2">
                      <p className="text-xs text-gray-500 dark:text-gray-400">Certificate #</p>
                      <p className="text-sm font-mono text-gray-900 dark:text-white">{cert.certificateNumber}</p>
                    </div>
                  )}
                </div>
              );
            })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
