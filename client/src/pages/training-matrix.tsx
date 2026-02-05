import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GraduationCap, Search, Calendar, Users, CheckCircle2, AlertCircle, XCircle, Award, MoreVertical, Edit, Trash2, ChevronDown, ChevronRight } from "lucide-react";
import { LoadingCardGrid, LoadingTableRows } from "@/components/ui/loading-skeletons";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { getCertificationStatus } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import AddEmployeeModal from "@/components/training/AddEmployeeModal";
import AddCertificationModal from "@/components/training/AddCertificationModal";
import EmployeeDetailsPanel from "@/components/training/EmployeeDetailsPanel";
import CertificationDetailsPanel from "@/components/training/CertificationDetailsPanel";
import EditCertificationModal from "@/components/training/EditCertificationModal";
import { ExpiryDateDisplay } from "@/components/training/ExpiryDateDisplay";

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
  scheme: string | null;
  category: string | null;
  variant: string | null;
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

type ActiveView = "dashboard" | "employees" | "certifications" | "calendar";

export default function TrainingMatrix() {
  const [activeView, setActiveView] = useState<ActiveView>("dashboard");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isAddEmployeeModalOpen, setIsAddEmployeeModalOpen] = useState(false);
  const [isAddCertificationModalOpen, setIsAddCertificationModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [isEmployeeDetailsOpen, setIsEmployeeDetailsOpen] = useState(false);
  const [selectedCertType, setSelectedCertType] = useState<CertificationType | null>(null);
  const [isCertDetailsOpen, setIsCertDetailsOpen] = useState(false);
  const [isEditCertModalOpen, setIsEditCertModalOpen] = useState(false);

  const { data: employees = [], isLoading: isLoadingEmployees } = useQuery<Employee[]>({
    queryKey: ["/api/training/employees"],
  });

  const { data: certifications = [], isLoading: isLoadingCerts } = useQuery<EmployeeCertification[]>({
    queryKey: ["/api/training/certifications"],
  });

  const { data: certificationTypes = [], isLoading: isLoadingTypes } = useQuery<CertificationType[]>({
    queryKey: ["/api/training/certification-types"],
  });

  const isLoading = isLoadingEmployees || isLoadingCerts || isLoadingTypes;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4 md:p-8">
      <PageHeader 
        activeView={activeView} 
        setActiveView={setActiveView}
        onAddTraining={() => setIsAddCertificationModalOpen(true)}
        onAddEmployee={() => setIsAddEmployeeModalOpen(true)}
        certifications={certifications}
      />
      
      <div className="mt-8">
        {isLoading ? (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <div className="hidden md:block">
              <LoadingCardGrid cardCount={6} />
            </div>
            <div className="block md:hidden">
              <LoadingCardGrid cardCount={3} />
            </div>
          </div>
        ) : (
          <>
            {activeView === "dashboard" && (
              <DashboardView 
                employees={employees} 
                certifications={certifications} 
                certificationTypes={certificationTypes}
                onAddEmployee={() => setIsAddEmployeeModalOpen(true)}
                onAddTraining={() => setIsAddCertificationModalOpen(true)}
                onViewExpired={() => {
                  setActiveView("employees");
                  setStatusFilter("expired");
                }}
              />
            )}
            {activeView === "employees" && (
              <EmployeesView 
                employees={employees}
                certifications={certifications}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                onAddEmployee={() => setIsAddEmployeeModalOpen(true)}
                onEmployeeClick={(employee) => {
                  setSelectedEmployee(employee);
                  setIsEmployeeDetailsOpen(true);
                }}
              />
            )}
            {activeView === "certifications" && (
              <CertificationsView 
                certificationTypes={certificationTypes}
                certifications={certifications}
                onCertTypeClick={(certType) => {
                  setSelectedCertType(certType);
                  setIsCertDetailsOpen(true);
                }}
                onEditCertType={(certType) => {
                  setSelectedCertType(certType);
                  setIsEditCertModalOpen(true);
                }}
              />
            )}
            {activeView === "calendar" && <CalendarView certifications={certifications} employees={employees} setActiveView={setActiveView} />}
          </>
        )}
      </div>

      <AddEmployeeModal 
        isOpen={isAddEmployeeModalOpen}
        onClose={() => setIsAddEmployeeModalOpen(false)}
      />

      <AddCertificationModal
        isOpen={isAddCertificationModalOpen}
        onClose={() => setIsAddCertificationModalOpen(false)}
      />

      <EmployeeDetailsPanel
        employee={selectedEmployee}
        certifications={certifications}
        isOpen={isEmployeeDetailsOpen}
        onClose={() => {
          setIsEmployeeDetailsOpen(false);
          setSelectedEmployee(null);
        }}
      />

      <CertificationDetailsPanel
        certificationType={selectedCertType}
        isOpen={isCertDetailsOpen}
        onClose={() => {
          setIsCertDetailsOpen(false);
          setSelectedCertType(null);
        }}
      />

      <EditCertificationModal
        certificationType={selectedCertType}
        isOpen={isEditCertModalOpen}
        onClose={() => {
          setIsEditCertModalOpen(false);
          setSelectedCertType(null);
        }}
      />
    </div>
  );
}

function PageHeader({ activeView, setActiveView, onAddTraining, onAddEmployee, certifications }: { 
  activeView: ActiveView; 
  setActiveView: (view: ActiveView) => void;
  onAddTraining: () => void;
  onAddEmployee: () => void;
  certifications: EmployeeCertification[];
}) {
  const handleGenerateReport = () => {
    const headers = ['Employee Name', 'Scheme', 'Category', 'Status', 'Expiry Date'];
    const rows = certifications.map(cert => [
      `${cert.employee.firstName} ${cert.employee.lastName}`,
      cert.certificationType?.scheme || '',
      cert.certificationType?.category || '',
      getCertificationStatus(cert),
      cert.expiryDate
    ]);
    
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'training-matrix-report.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6 md:p-8">
      <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-6 mb-8">
        <div>
          <h1 className="text-4xl font-black text-gray-900 dark:text-white flex items-center gap-4">
            <GraduationCap className="h-12 w-12" />
            Training Matrix
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-3 text-base leading-relaxed">
            Manage employee certifications, track compliance, and schedule renewals
          </p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3">
          <button 
            onClick={onAddEmployee}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-md"
            data-testid="button-add-employee"
          >
            + Add Employee
          </button>
          <button 
            onClick={onAddTraining}
            className="px-4 py-2.5 border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-gray-400 dark:hover:border-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded-lg font-medium"
            data-testid="button-add-training"
          >
            Add Certification
          </button>
          <button 
            onClick={handleGenerateReport}
            className="px-4 py-2.5 border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-gray-400 dark:hover:border-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded-lg font-medium"
            data-testid="button-generate-report"
          >
            Generate Report
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-1 border-t border-gray-200 dark:border-gray-700 pt-6">
        <ViewTab
          label="Dashboard"
          icon={<CheckCircle2 className="h-5 w-5" />}
          active={activeView === "dashboard"}
          onClick={() => setActiveView("dashboard")}
        />
        <ViewTab
          label="Employees"
          icon={<Users className="h-5 w-5" />}
          active={activeView === "employees"}
          onClick={() => setActiveView("employees")}
        />
        <ViewTab
          label="Certifications"
          icon={<Award className="h-5 w-5" />}
          active={activeView === "certifications"}
          onClick={() => setActiveView("certifications")}
        />
        <ViewTab
          label="Renewal Calendar"
          icon={<Calendar className="h-5 w-5" />}
          active={activeView === "calendar"}
          onClick={() => setActiveView("calendar")}
        />
      </div>
    </div>
  );
}

function ViewTab({ label, icon, active, onClick }: { label: string; icon: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`
        relative px-6 py-3 font-medium flex items-center justify-center gap-2 flex-1 sm:flex-initial
        ${active 
          ? "text-blue-600 dark:text-blue-400" 
          : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
        }
      `}
      data-testid={`button-view-${label.toLowerCase().replace(' ', '-')}`}
    >
      {icon}
      <span>{label}</span>
      {active && (
        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400" />
      )}
    </button>
  );
}

function DashboardView({ employees, certifications, certificationTypes, onAddEmployee, onAddTraining, onViewExpired }: { 
  employees: Employee[]; 
  certifications: EmployeeCertification[];
  certificationTypes: CertificationType[];
  onAddEmployee: () => void;
  onAddTraining: () => void;
  onViewExpired: () => void;
}) {
  // Only count active employees for stats and alerts
  const activeEmployees = employees.filter(emp => emp.status === 'active');
  const activeEmployeeIds = new Set(activeEmployees.map(emp => emp.id));
  const activeCertifications = certifications.filter(cert => activeEmployeeIds.has(cert.employeeId));
  
  const stats = {
    totalEmployees: activeEmployees.length,
    expiringSoon: activeCertifications.filter(cert => getCertificationStatus(cert) === 'Expiring Soon').length,
    expired: activeCertifications.filter(cert => {
      const status = getCertificationStatus(cert);
      return status === 'Expired' || status === 'Revoked' || status === 'Suspended';
    }).length,
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <MetricCard
          title="Total Employees"
          value={stats.totalEmployees}
          icon={<Users className="h-8 w-8" />}
          status="neutral"
          subtitle="In training matrix"
        />
        <MetricCard
          title="Expiring Soon"
          value={stats.expiringSoon}
          icon={<AlertCircle className="h-8 w-8" />}
          status="warning"
          subtitle="Within 30 days"
        />
        <MetricCard
          title="Expired"
          value={stats.expired}
          icon={<XCircle className="h-8 w-8" />}
          status="danger"
          subtitle="Need immediate renewal"
          showAction={stats.expired > 0}
          onAction={onViewExpired}
        />
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border-2 border-gray-200 dark:border-gray-700 shadow-sm p-8">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">Certification Overview</h2>
        {certificationTypes.length === 0 ? (
          <EmptyState
            icon="🎓"
            title="No certification types configured"
            description="Get started by adding the certification types your employees need to track. You can customize validity periods and requirements for each role."
            actionLabel="Add Certification"
            onAction={onAddTraining}
          />
        ) : (
          <div className="text-center py-12 text-gray-600 dark:text-gray-400">
            <p className="text-lg">Certification breakdown will be displayed here based on {certificationTypes.length} certification types.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({ title, value, icon, status, subtitle, showAction, onAction }: { 
  title: string; 
  value: number; 
  icon: React.ReactNode; 
  status: 'neutral' | 'warning' | 'danger';
  subtitle: string;
  showAction?: boolean;
  onAction?: () => void;
}) {
  const styles = {
    neutral: {
      card: 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700',
      iconBg: 'bg-blue-500',
      iconRing: 'ring-blue-100 dark:ring-blue-900/50',
      iconShadow: 'shadow-blue-500/30',
      number: 'text-gray-900 dark:text-white'
    },
    warning: {
      card: 'bg-gradient-to-br from-orange-50 via-orange-50/50 to-white dark:from-orange-900/20 dark:to-gray-800 border-orange-300 dark:border-orange-700 ring-2 ring-orange-100 dark:ring-orange-900/50',
      iconBg: 'bg-orange-500',
      iconRing: 'ring-orange-100 dark:ring-orange-900/50',
      iconShadow: 'shadow-orange-500/30',
      number: 'text-orange-900 dark:text-orange-200'
    },
    danger: {
      card: 'bg-gradient-to-br from-red-50 via-red-50/50 to-white dark:from-red-900/20 dark:to-gray-800 border-red-300 dark:border-red-700 ring-2 ring-red-100 dark:ring-red-900/50',
      iconBg: 'bg-red-500',
      iconRing: 'ring-red-100 dark:ring-red-900/50',
      iconShadow: 'shadow-red-500/30',
      number: 'text-red-900 dark:text-red-200'
    }
  };

  const style = styles[status];

  return (
    <div className={`
      rounded-2xl border-2 p-5 shadow-md
      ${style.card}
    `}>
      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 shadow-md ${style.iconBg}`}>
        <div className="text-white">
          {icon}
        </div>
      </div>
      
      <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
        {title}
      </p>
      
      <p className={`text-6xl font-black tracking-tighter leading-none mb-2 ${style.number}`}>
        {value}
      </p>
      
      <p className="text-sm text-gray-600 dark:text-gray-400 font-medium mb-3">
        {subtitle}
      </p>

      {showAction && onAction && (
        <button 
          onClick={onAction}
          className="w-full mt-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg shadow-sm"
          data-testid="button-view-expired-details"
        >
          View Details
        </button>
      )}
    </div>
  );
}

function EmptyState({ 
  icon, 
  title, 
  description, 
  actionLabel, 
  onAction 
}: {
  icon: string;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4">
      <div className="mb-8">
        <div className="w-32 h-32 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center shadow-md">
          <span className="text-6xl">{icon}</span>
        </div>
      </div>
      
      <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-3">
        {title}
      </h3>
      
      <p className="text-base text-gray-600 dark:text-gray-400 text-center max-w-md mb-8 leading-relaxed">
        {description}
      </p>
      
      <button 
        onClick={onAction}
        className="px-8 py-3.5 border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-gray-400 dark:hover:border-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded-xl font-semibold text-lg"
      >
        {actionLabel}
      </button>
    </div>
  );
}

function EmployeesView({ employees, certifications, searchTerm, setSearchTerm, statusFilter, setStatusFilter, onAddEmployee, onEmployeeClick }: {
  employees: Employee[];
  certifications: EmployeeCertification[];
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  statusFilter: string;
  setStatusFilter: (filter: string) => void;
  onAddEmployee: () => void;
  onEmployeeClick: (employee: Employee) => void;
}) {
  const filteredEmployees = employees.filter(emp => {
    const matchesSearch = 
      emp.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.lastName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.role.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (!matchesSearch) return false;
    
    if (statusFilter === "all") return true;
    
    const empCerts = certifications.filter(c => c.employeeId === emp.id);
    
    if (statusFilter === "compliant") {
      return empCerts.every(cert => {
        const status = getCertificationStatus(cert);
        return status === 'Valid' || status === 'Expiring Soon';
      });
    }
    
    if (statusFilter === "expiring") {
      return empCerts.some(cert => getCertificationStatus(cert) === 'Expiring Soon');
    }
    
    if (statusFilter === "expired") {
      return empCerts.some(cert => {
        const status = getCertificationStatus(cert);
        return status === 'Expired' || status === 'Revoked' || status === 'Suspended';
      });
    }
    
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search employee name, role, or ID..."
              className="w-full pl-12 pr-4 py-3.5 bg-white dark:bg-gray-700 border-2 border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-blue-500 focus:outline-none font-medium"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              data-testid="input-search-employees"
            />
          </div>
          <select
            className="px-4 py-3.5 border-2 border-gray-200 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:border-blue-500 focus:outline-none font-medium"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            data-testid="select-status-filter"
          >
            <option value="all">All Statuses</option>
            <option value="compliant">✅ Compliant Only</option>
            <option value="expiring">⚠️ Expiring Soon</option>
            <option value="expired">❌ Expired</option>
          </select>
        </div>
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-600 dark:text-gray-400 font-medium">
            Showing <span className="font-bold text-gray-900 dark:text-white">{filteredEmployees.length}</span> of <span className="font-bold text-gray-900 dark:text-white">{employees.length}</span> employees
          </p>
          {employees.length === 0 && (
            <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
              <span>Add employees to get started</span>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border-2 border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
        {filteredEmployees.length === 0 ? (
          <EmptyState
            icon="👥"
            title="No employees found"
            description="Add employees to begin tracking their certifications and training compliance."
            actionLabel="Add Employee"
            onAction={onAddEmployee}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-900 border-b-2 border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="text-left px-6 py-4 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Employee</th>
                  <th className="text-left px-6 py-4 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Role</th>
                  <th className="text-center px-6 py-4 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Status</th>
                  <th className="text-center px-6 py-4 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Certifications</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((employee) => {
                  const empCerts = certifications.filter(c => c.employeeId === employee.id);
                  return (
                    <tr 
                      key={employee.id} 
                      className="border-b border-gray-100 dark:border-gray-800 hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer transition-colors"
                      onClick={() => onEmployeeClick(employee)}
                      data-testid={`employee-row-${employee.id}`}
                    >
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-semibold text-gray-900 dark:text-white">{employee.firstName} {employee.lastName}</p>
                          <p className="text-sm text-gray-600 dark:text-gray-400">{employee.employeeNumber}</p>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-900 dark:text-white font-medium">{employee.role}</td>
                      <td className="px-6 py-4 text-center">
                        <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">
                          {employee.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-2xl font-black text-gray-900 dark:text-white">{empCerts.length}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function CertificationsView({ certificationTypes, certifications, onCertTypeClick, onEditCertType }: {
  certificationTypes: CertificationType[];
  certifications: EmployeeCertification[];
  onCertTypeClick: (certType: CertificationType) => void;
  onEditCertType: (certType: CertificationType) => void;
}) {
  const [searchTerm, setSearchTerm] = useState("");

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

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-gray-800 rounded-2xl border-2 border-gray-200 dark:border-gray-700 shadow-sm p-6">
        <div className="flex flex-col md:flex-row gap-4 md:items-center md:justify-between mb-6">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
            Certification Schemes ({filteredSchemeData.length}{searchTerm && filteredSchemeData.length !== schemeData.length ? ` of ${schemeData.length}` : ''})
          </h2>
          
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search schemes, categories, variants..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border-2 border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
              data-testid="input-search-certifications"
            />
          </div>
        </div>

        {!hasResults ? (
          <EmptyState
            icon="🏆"
            title="No certifications found"
            description={searchTerm ? "No certifications match your search." : "Start by adding certification types to track employee training and compliance."}
            actionLabel="Clear Search"
            onAction={() => setSearchTerm("")}
          />
        ) : (
          <Accordion type="multiple" className="space-y-4">
            {filteredSchemeData.map((schemeGroup) => (
              <AccordionItem
                key={schemeGroup.scheme}
                value={schemeGroup.scheme}
                className="border-2 border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden"
                data-testid={`accordion-scheme-${schemeGroup.scheme}`}
              >
                <AccordionTrigger className="px-6 py-4 hover:bg-gray-50 dark:hover:bg-gray-700/50 [&[data-state=open]]:bg-blue-50 dark:[&[data-state=open]]:bg-blue-900/20">
                  <div className="flex items-center justify-between w-full pr-4">
                    <div className="flex items-center gap-4">
                      <Award className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                      <div className="text-left">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                          {schemeGroup.scheme}
                        </h3>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          {schemeGroup.totalTypes} certification type{schemeGroup.totalTypes !== 1 ? 's' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-6">
                      <div className="text-right">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Total Employees</p>
                        <p className="text-2xl font-black text-gray-900 dark:text-white">
                          {schemeGroup.totalEmployees}
                        </p>
                      </div>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-4">
                  <div className="pt-2">
                    {/* Desktop Table View */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                          <tr>
                            <th className="text-left px-4 py-3 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Category</th>
                            <th className="text-left px-4 py-3 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Variant</th>
                            <th className="text-center px-4 py-3 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Validity</th>
                            <th className="text-center px-4 py-3 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Employees</th>
                            <th className="text-right px-4 py-3 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {schemeGroup.certTypes.map((certType) => (
                            <tr 
                              key={certType.id}
                              className="border-b border-gray-100 dark:border-gray-800 hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer"
                              onClick={() => onCertTypeClick(certType)}
                              data-testid={`certification-row-${certType.id}`}
                            >
                              <td className="px-4 py-3">
                                <p className="font-semibold text-gray-900 dark:text-white">
                                  {certType.category || '-'}
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <p className="text-gray-700 dark:text-gray-300">
                                  {certType.variant || '-'}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-center text-gray-900 dark:text-white font-medium">
                                {certType.validityPeriodMonths ? `${certType.validityPeriodMonths} months` : '-'}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span className="text-xl font-black text-gray-900 dark:text-white">
                                  {certType.employeeCount}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                <CertificationActions certType={certType} onEdit={() => onEditCertType(certType)} />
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
                          className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:border-blue-500 dark:hover:border-blue-500 cursor-pointer"
                          onClick={() => onCertTypeClick(certType)}
                          data-testid={`certification-card-${certType.id}`}
                        >
                          <div className="flex justify-between items-start mb-2">
                            <div className="flex-1">
                              <p className="font-semibold text-gray-900 dark:text-white">
                                {certType.category || 'Uncategorized'}
                              </p>
                              {certType.variant && (
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                  {certType.variant}
                                </p>
                              )}
                            </div>
                            <div onClick={(e) => e.stopPropagation()}>
                              <CertificationActions certType={certType} onEdit={() => onEditCertType(certType)} />
                            </div>
                          </div>
                          <div className="flex justify-between items-center pt-2 border-t border-gray-200 dark:border-gray-700">
                            <div>
                              <p className="text-xs text-gray-500 dark:text-gray-400">Validity</p>
                              <p className="font-semibold text-gray-900 dark:text-white">
                                {certType.validityPeriodMonths ? `${certType.validityPeriodMonths} months` : '-'}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-gray-500 dark:text-gray-400">Employees</p>
                              <p className="text-xl font-black text-gray-900 dark:text-white">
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
}

function CertificationActions({ certType, onEdit }: {
  certType: CertificationType & { employeeCount: number };
  onEdit: () => void;
}) {
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={(e) => e.stopPropagation()}
            data-testid={`button-more-actions-${certType.id}`}
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              onEdit();
            }}
            className="cursor-pointer"
            data-testid={`button-edit-${certType.id}`}
          >
            <Edit className="h-4 w-4 mr-2" />
            Edit Certification
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              setShowDeleteDialog(true);
            }}
            className="cursor-pointer text-red-600 dark:text-red-400 focus:text-red-600 dark:focus:text-red-400"
            data-testid={`button-delete-${certType.id}`}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete Certification
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DeleteCertificationDialog
        certType={certType}
        isOpen={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
      />
    </>
  );
}

function DeleteCertificationDialog({ certType, isOpen, onClose }: {
  certType: CertificationType & { employeeCount: number };
  isOpen: boolean;
  onClose: () => void;
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      await apiRequest('DELETE', `/api/training/certification-types/${certType.id}`);

      queryClient.invalidateQueries({ queryKey: ["/api/training/certification-types"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] });

      toast({
        title: "Certification deleted",
        description: `${certType.name} has been deleted successfully.`,
      });

      onClose();
    } catch (error) {
      console.error("Failed to delete certification:", error);
      toast({
        title: "Error",
        description: "Failed to delete certification. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div 
        className="bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4 mb-4">
          <div className="w-12 h-12 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center flex-shrink-0">
            <XCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
          </div>
          <div className="flex-1">
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-1">
              Delete {certType.name}?
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              This will permanently delete this certification type and remove it from all {certType.employeeCount} employee{certType.employeeCount !== 1 ? 's' : ''}.
            </p>
          </div>
        </div>

        <div className="bg-red-50 dark:bg-red-900/20 border-2 border-red-200 dark:border-red-800 rounded-lg p-4 mb-6">
          <p className="text-sm font-semibold text-red-900 dark:text-red-200">
            ⚠️ This action cannot be undone
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            disabled={isDeleting}
            className="flex-1 px-4 py-2.5 border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg font-semibold disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={isDeleting}
            className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold disabled:opacity-50"
            data-testid="button-confirm-delete"
          >
            {isDeleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

function CalendarView({ certifications, employees, setActiveView }: { certifications: EmployeeCertification[]; employees: Employee[]; setActiveView: (view: ActiveView) => void }) {
  const today = new Date();
  const thirtyDaysFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

  // Only show renewals for active employees
  const activeEmployeeIds = new Set(employees.filter(emp => emp.status === 'active').map(emp => emp.id));
  
  const upcomingRenewals = certifications
    .filter(cert => {
      // Exclude inactive employees from renewal alerts
      if (!activeEmployeeIds.has(cert.employeeId)) return false;
      const expiryDate = new Date(cert.expiryDate);
      return expiryDate > today && expiryDate <= thirtyDaysFromNow;
    })
    .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-gray-800 rounded-2xl border-2 border-gray-200 dark:border-gray-700 shadow-sm p-8">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">Upcoming Renewals (Next 30 Days)</h2>
        {upcomingRenewals.length === 0 ? (
          <EmptyState
            icon="📅"
            title="No upcoming renewals"
            description="Great news! No certifications are expiring in the next 30 days. Your team is compliant."
            actionLabel="View All Certifications"
            onAction={() => setActiveView('certifications')}
          />
        ) : (
          <div className="space-y-3">
            {upcomingRenewals.map((renewal) => {
              const daysUntilExpiry = Math.ceil((new Date(renewal.expiryDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
              const isUrgent = daysUntilExpiry <= 15;
              
              return (
                <div 
                  key={renewal.id} 
                  className={`
                    flex items-center justify-between p-5 rounded-xl border-2 shadow-sm
                    ${isUrgent 
                      ? 'bg-red-50 dark:from-red-900/20 dark:to-gray-800 border-red-400 dark:border-red-700' 
                      : 'bg-orange-50 dark:from-orange-900/20 dark:to-gray-800 border-orange-300 dark:border-orange-700'
                    }
                  `}
                >
                  <div className="flex-1">
                    <p className="font-bold text-gray-900 dark:text-white text-lg">
                      {renewal.employee.firstName} {renewal.employee.lastName}
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 font-medium">{renewal.certificationType.name}</p>
                  </div>
                  <div className="text-right">
                    <span className={`
                      px-4 py-2 rounded-lg text-sm font-bold inline-block shadow-sm
                      ${isUrgent 
                        ? "bg-red-500 text-white" 
                        : "bg-orange-500 text-white"
                      }
                    `}>
                      {daysUntilExpiry} days
                    </span>
                    <p className="text-xs mt-2 font-medium">
                      <ExpiryDateDisplay date={renewal.expiryDate} />
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
