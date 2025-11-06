import { X, Award, Calendar, AlertCircle, CheckCircle, XCircle, Clock } from "lucide-react";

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

type CertificationType = {
  id: number;
  name: string;
  description: string | null;
  category: string | null;
  validityPeriodMonths: number | null;
  isRequired: boolean;
  sortOrder: number;
};

type EmployeeCertification = {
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

interface EmployeeDetailsPanelProps {
  employee: Employee | null;
  certifications: EmployeeCertification[];
  isOpen: boolean;
  onClose: () => void;
}

export default function EmployeeDetailsPanel({
  employee,
  certifications,
  isOpen,
  onClose
}: EmployeeDetailsPanelProps) {
  if (!employee) return null;

  // Normalize to start-of-day to avoid time-of-day comparison issues
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const thirtyDaysFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

  const employeeCerts = certifications.filter(cert => cert.employeeId === employee.id);

  const expiredCerts = employeeCerts.filter(cert => {
    const expiryDate = new Date(cert.expiryDate);
    expiryDate.setHours(0, 0, 0, 0);
    return expiryDate < today;
  });
  
  const expiringSoonCerts = employeeCerts.filter(cert => {
    const expiryDate = new Date(cert.expiryDate);
    expiryDate.setHours(0, 0, 0, 0);
    return expiryDate >= today && expiryDate <= thirtyDaysFromNow;
  });
  
  const validCerts = employeeCerts.filter(cert => {
    const expiryDate = new Date(cert.expiryDate);
    expiryDate.setHours(0, 0, 0, 0);
    return expiryDate > thirtyDaysFromNow;
  });

  const getStatusBadge = (cert: EmployeeCertification) => {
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

  const getDaysUntilExpiry = (expiryDate: string) => {
    const days = Math.ceil((new Date(expiryDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (days < 0) {
      return `${Math.abs(days)} days ago`;
    }
    return `${days} days`;
  };

  return (
    <>
      {/* Overlay */}
      <div
        className={`fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity z-40 ${
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className={`fixed top-0 right-0 h-full w-full md:w-[600px] bg-white dark:bg-gray-800 shadow-2xl transform transition-transform duration-300 ease-out z-50 ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b-2 border-gray-200 dark:border-gray-700 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800">
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                {employee.firstName} {employee.lastName}
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 font-medium">
                {employee.role} • {employee.employeeNumber}
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/50 dark:hover:bg-gray-700 rounded-lg transition-colors"
              data-testid="button-close-employee-details"
            >
              <X className="w-6 h-6 text-gray-600 dark:text-gray-400" />
            </button>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-3 gap-4 p-6 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
            <div className="text-center">
              <div className="text-3xl font-black text-green-600 dark:text-green-400">
                {validCerts.length}
              </div>
              <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 font-medium">Valid</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-black text-orange-600 dark:text-orange-400">
                {expiringSoonCerts.length}
              </div>
              <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 font-medium">Expiring</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-black text-red-600 dark:text-red-400">
                {expiredCerts.length}
              </div>
              <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 font-medium">Expired</div>
            </div>
          </div>

          {/* Certifications List */}
          <div className="flex-1 overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Certifications ({employeeCerts.length})
              </h3>
            </div>

            {employeeCerts.length === 0 ? (
              <div className="text-center py-12">
                <Award className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
                <p className="text-gray-500 dark:text-gray-400 font-medium">
                  No certifications on record
                </p>
                <p className="text-sm text-gray-400 dark:text-gray-500 mt-2">
                  Add certifications to track compliance
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {employeeCerts
                  .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime())
                  .map((cert) => (
                    <div
                      key={cert.id}
                      className="border-2 border-gray-200 dark:border-gray-700 rounded-xl p-4 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                      data-testid={`certification-card-${cert.id}`}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <h4 className="font-bold text-gray-900 dark:text-white text-base">
                            {cert.certificationType.name}
                          </h4>
                          {cert.certificateNumber && (
                            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                              #{cert.certificateNumber}
                            </p>
                          )}
                        </div>
                        {getStatusBadge(cert)}
                      </div>

                      <div className="grid grid-cols-2 gap-3 mt-3">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1">
                            <Calendar className="w-3.5 h-3.5" />
                            <span className="font-medium">Issue Date</span>
                          </div>
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">
                            {cert.issueDate}
                          </p>
                        </div>

                        <div>
                          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span className="font-medium">Expiry Date</span>
                          </div>
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">
                            {cert.expiryDate}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            {getDaysUntilExpiry(cert.expiryDate)}
                          </p>
                        </div>
                      </div>

                      {cert.notes && (
                        <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                          <p className="text-xs text-gray-600 dark:text-gray-400">
                            {cert.notes}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
