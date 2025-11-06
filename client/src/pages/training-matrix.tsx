import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { GraduationCap, Search, Calendar, Users, CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import AddEmployeeModal from "@/components/training/AddEmployeeModal";
import AddCertificationModal from "@/components/training/AddCertificationModal";
import EmployeeDetailsPanel from "@/components/training/EmployeeDetailsPanel";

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

type ActiveView = "dashboard" | "employees" | "calendar";

export default function TrainingMatrix() {
  const [activeView, setActiveView] = useState<ActiveView>("dashboard");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isAddEmployeeModalOpen, setIsAddEmployeeModalOpen] = useState(false);
  const [isAddCertificationModalOpen, setIsAddCertificationModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [isEmployeeDetailsOpen, setIsEmployeeDetailsOpen] = useState(false);

  const { data: employees = [] } = useQuery<Employee[]>({
    queryKey: ["/api/training/employees"],
  });

  const { data: certifications = [] } = useQuery<EmployeeCertification[]>({
    queryKey: ["/api/training/certifications"],
  });

  const { data: certificationTypes = [] } = useQuery<CertificationType[]>({
    queryKey: ["/api/training/certification-types"],
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4 md:p-8">
      <PageHeader 
        activeView={activeView} 
        setActiveView={setActiveView}
        onAddTraining={() => setIsAddCertificationModalOpen(true)}
        onAddEmployee={() => setIsAddEmployeeModalOpen(true)}
      />
      
      <div className="mt-8">
        {activeView === "dashboard" && (
          <DashboardView 
            employees={employees} 
            certifications={certifications} 
            certificationTypes={certificationTypes}
            onAddEmployee={() => setIsAddEmployeeModalOpen(true)}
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
        {activeView === "calendar" && <CalendarView certifications={certifications} />}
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
    </div>
  );
}

function PageHeader({ activeView, setActiveView, onAddTraining, onAddEmployee }: { 
  activeView: ActiveView; 
  setActiveView: (view: ActiveView) => void;
  onAddTraining: () => void;
  onAddEmployee: () => void;
}) {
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
            className="px-4 py-2.5 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg font-medium"
            data-testid="button-generate-report"
          >
            Generate Report
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 border-t border-gray-200 dark:border-gray-700 pt-6">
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
        px-6 py-3 rounded-lg font-semibold flex items-center gap-2 flex-1 sm:flex-initial
        ${active 
          ? "bg-blue-600 text-white shadow-md" 
          : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700"
        }
      `}
      data-testid={`button-view-${label.toLowerCase().replace(' ', '-')}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function DashboardView({ employees, certifications, certificationTypes, onAddEmployee }: { 
  employees: Employee[]; 
  certifications: EmployeeCertification[];
  certificationTypes: CertificationType[];
  onAddEmployee: () => void;
}) {
  const today = new Date();
  const thirtyDaysFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

  const stats = {
    totalEmployees: employees.length,
    expiringSoon: certifications.filter(cert => {
      const expiryDate = new Date(cert.expiryDate);
      return expiryDate > today && expiryDate <= thirtyDaysFromNow;
    }).length,
    expired: certifications.filter(cert => new Date(cert.expiryDate) < today).length,
  };

  return (
    <div className="space-y-8">
      {stats.expired > 0 && (
        <div className="relative bg-red-50 dark:from-red-900/20 dark:to-red-800/20 border-2 border-red-400 dark:border-red-700 p-6 rounded-2xl shadow-md">
          <div className="absolute top-4 right-4">
            <span className="flex h-3 w-3 rounded-full bg-red-500"></span>
          </div>
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-red-500 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-md">
              <AlertCircle className="h-8 w-8 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="text-xl font-bold text-red-900 dark:text-red-100">Urgent Action Required</h3>
              <p className="text-red-800 dark:text-red-200 mt-1 leading-relaxed">
                {stats.expired} certification{stats.expired !== 1 ? 's have' : ' has'} expired. Employees may not be compliant to work.
              </p>
              <button className="mt-4 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold shadow-md">
                View Expired Certifications →
              </button>
            </div>
          </div>
        </div>
      )}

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
        />
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border-2 border-gray-200 dark:border-gray-700 shadow-sm p-8">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">Certification Overview</h2>
        {certificationTypes.length === 0 ? (
          <EmptyState
            icon="🎓"
            title="No certification types configured"
            description="Get started by adding the certification types your employees need to track. You can customize validity periods and requirements for each role."
            actionLabel="Add Certification Type"
            onAction={() => console.log('Add certification type feature coming soon')}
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

function MetricCard({ title, value, icon, status, subtitle }: { 
  title: string; 
  value: number; 
  icon: React.ReactNode; 
  status: 'neutral' | 'warning' | 'danger';
  subtitle: string; 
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
      rounded-2xl border-2 p-8 shadow-md
      ${style.card}
    `}>
      <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-6 shadow-md ${style.iconBg}`}>
        <div className="text-white">
          {icon}
        </div>
      </div>
      
      <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
        {title}
      </p>
      
      <p className={`text-8xl font-black tracking-tighter leading-none mb-2 ${style.number}`}>
        {value}
      </p>
      
      <p className="text-sm text-gray-600 dark:text-gray-400 font-medium">
        {subtitle}
      </p>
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
  const today = new Date();
  const thirtyDaysFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

  const filteredEmployees = employees.filter(emp => {
    const matchesSearch = 
      emp.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.lastName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.role.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (!matchesSearch) return false;
    
    if (statusFilter === "all") return true;
    
    const empCerts = certifications.filter(c => c.employeeId === emp.id);
    
    if (statusFilter === "compliant") {
      return empCerts.every(cert => new Date(cert.expiryDate) > today);
    }
    
    if (statusFilter === "expiring") {
      return empCerts.some(cert => {
        const expiryDate = new Date(cert.expiryDate);
        return expiryDate > today && expiryDate <= thirtyDaysFromNow;
      });
    }
    
    if (statusFilter === "expired") {
      return empCerts.some(cert => new Date(cert.expiryDate) < today);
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

function CalendarView({ certifications }: { certifications: EmployeeCertification[] }) {
  const today = new Date();
  const thirtyDaysFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

  const upcomingRenewals = certifications
    .filter(cert => {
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
            onAction={() => console.log('View all - will implement in future')}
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
                    <p className="text-xs text-gray-500 dark:text-gray-500 mt-2 font-medium">{renewal.expiryDate}</p>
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
