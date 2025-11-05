import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GraduationCap, Download, FileText, Plus, Calendar, Users, CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";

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

  const { data: employees = [], isLoading: loadingEmployees } = useQuery<Employee[]>({
    queryKey: ["/api/training/employees"],
  });

  const { data: certifications = [], isLoading: loadingCertifications } = useQuery<EmployeeCertification[]>({
    queryKey: ["/api/training/certifications"],
  });

  const { data: certificationTypes = [] } = useQuery<CertificationType[]>({
    queryKey: ["/api/training/certification-types"],
  });

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 md:p-8">
      <PageHeader activeView={activeView} setActiveView={setActiveView} />
      
      <div className="mt-6">
        {activeView === "dashboard" && <DashboardView employees={employees} certifications={certifications} certificationTypes={certificationTypes} />}
        {activeView === "employees" && (
          <EmployeesView 
            employees={employees}
            certifications={certifications}
            certificationTypes={certificationTypes}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
          />
        )}
        {activeView === "calendar" && <CalendarView certifications={certifications} />}
      </div>
    </div>
  );
}

function PageHeader({ activeView, setActiveView }: { activeView: ActiveView; setActiveView: (view: ActiveView) => void }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 md:p-6">
      <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
            <GraduationCap className="h-8 w-8 md:h-10 md:w-10" />
            Training Matrix
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2 text-sm md:text-base">
            Manage employee certifications, track compliance, and schedule renewals
          </p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3">
          <Button variant="outline" className="flex items-center gap-2" data-testid="button-export-excel">
            <Download className="h-4 w-4" />
            <span className="font-medium">Export Excel</span>
          </Button>
          <Button variant="outline" className="flex items-center gap-2" data-testid="button-generate-report">
            <FileText className="h-4 w-4" />
            <span className="font-medium">Generate Report</span>
          </Button>
          <Button className="flex items-center gap-2" data-testid="button-add-training">
            <Plus className="h-4 w-4" />
            <span className="font-medium">Add Training</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 border-t border-gray-200 dark:border-gray-700 pt-4">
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
        px-4 md:px-6 py-3 rounded-lg font-medium flex items-center gap-2 flex-1 sm:flex-initial
        ${active 
          ? "bg-blue-600 text-white shadow-md" 
          : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
        }
      `}
      data-testid={`button-view-${label.toLowerCase().replace(' ', '-')}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function DashboardView({ employees, certifications, certificationTypes }: { 
  employees: Employee[]; 
  certifications: EmployeeCertification[];
  certificationTypes: CertificationType[];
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
    <div className="space-y-6">
      {stats.expired > 0 && (
        <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 p-4 rounded-r-lg">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-6 w-6 text-red-600 dark:text-red-400 flex-shrink-0" />
            <div>
              <h3 className="font-bold text-red-900 dark:text-red-100">Urgent Action Required</h3>
              <p className="text-red-800 dark:text-red-200 text-sm mt-1">
                {stats.expired} certifications have expired. Employees may not be compliant to work.
              </p>
              <Button variant="destructive" className="mt-3">
                View Expired Certifications →
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
        <MetricCard
          title="Total Employees"
          value={stats.totalEmployees}
          icon={<Users className="h-8 w-8" />}
          color="blue"
          subtitle="In training matrix"
        />
        <MetricCard
          title="Expiring Soon"
          value={stats.expiringSoon}
          icon={<AlertCircle className="h-8 w-8" />}
          color="orange"
          subtitle="Within 30 days"
        />
        <MetricCard
          title="Expired"
          value={stats.expired}
          icon={<XCircle className="h-8 w-8" />}
          color="red"
          subtitle="Need immediate renewal"
          urgent={stats.expired > 0}
        />
      </div>

      <Card className="p-6">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Certification Overview</h3>
        <div className="text-gray-600 dark:text-gray-400 text-center py-8">
          {certificationTypes.length === 0 ? (
            <p>No certification types configured yet. Add certification types to begin tracking.</p>
          ) : (
            <p>Certification breakdown will be displayed here based on {certificationTypes.length} certification types.</p>
          )}
        </div>
      </Card>
    </div>
  );
}

function MetricCard({ title, value, icon, color, subtitle, urgent }: { 
  title: string; 
  value: number; 
  icon: React.ReactNode; 
  color: string; 
  subtitle: string; 
  urgent?: boolean;
}) {
  const colorStyles: { [key: string]: string } = {
    blue: "bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400",
    green: "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-600 dark:text-green-400",
    orange: "bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800 text-orange-600 dark:text-orange-400",
    red: "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400",
  };

  return (
    <Card className={`p-6 ${urgent ? "shadow-lg" : ""}`}>
      <div className="flex items-center justify-between mb-4">
        <div className={`w-14 h-14 rounded-xl flex items-center justify-center ${colorStyles[color]}`}>
          {icon}
        </div>
      </div>
      <p className="text-gray-600 dark:text-gray-400 text-sm font-medium mb-1">{title}</p>
      <p className="text-4xl font-bold text-gray-900 dark:text-white mb-1">{value}</p>
      <p className="text-gray-500 dark:text-gray-500 text-xs">{subtitle}</p>
    </Card>
  );
}

function EmployeesView({ employees, certifications, certificationTypes, searchTerm, setSearchTerm, statusFilter, setStatusFilter }: {
  employees: Employee[];
  certifications: EmployeeCertification[];
  certificationTypes: CertificationType[];
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  statusFilter: string;
  setStatusFilter: (filter: string) => void;
}) {
  const filteredEmployees = employees.filter(emp => {
    const matchesSearch = 
      emp.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.lastName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.role.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  return (
    <div className="space-y-6">
      <Card className="p-4 md:p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <Input
              type="text"
              placeholder="🔍 Search employee name, role, or ID..."
              className="w-full"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              data-testid="input-search-employees"
            />
          </div>
          <select
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800"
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
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-4">
          Showing {filteredEmployees.length} of {employees.length} employees
        </p>
      </Card>

      <Card className="overflow-hidden">
        {filteredEmployees.length === 0 ? (
          <div className="text-center py-12 text-gray-600 dark:text-gray-400">
            No employees found. Add employees to begin tracking their certifications.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="text-left px-4 py-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Employee</th>
                  <th className="text-left px-4 py-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Role</th>
                  <th className="text-center px-4 py-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Status</th>
                  <th className="text-center px-4 py-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Certifications</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((employee) => {
                  const empCerts = certifications.filter(c => c.employeeId === employee.id);
                  return (
                    <tr key={employee.id} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                      <td className="px-4 py-4">
                        <div>
                          <p className="font-medium text-gray-900 dark:text-white">{employee.firstName} {employee.lastName}</p>
                          <p className="text-sm text-gray-600 dark:text-gray-400">{employee.employeeNumber}</p>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-gray-900 dark:text-white">{employee.role}</td>
                      <td className="px-4 py-4 text-center">
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">
                          {employee.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center text-gray-900 dark:text-white">{empCerts.length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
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
      <Card className="p-6">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Upcoming Renewals (Next 30 Days)</h3>
        {upcomingRenewals.length === 0 ? (
          <div className="text-center py-8 text-gray-600 dark:text-gray-400">
            No certifications expiring in the next 30 days.
          </div>
        ) : (
          <div className="space-y-3">
            {upcomingRenewals.map((renewal) => {
              const daysUntilExpiry = Math.ceil((new Date(renewal.expiryDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
              return (
                <div key={renewal.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                  <div className="flex-1">
                    <p className="font-medium text-gray-900 dark:text-white">
                      {renewal.employee.firstName} {renewal.employee.lastName}
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{renewal.certificationType.name}</p>
                  </div>
                  <div className="text-right">
                    <span className={`
                      px-3 py-1 rounded-full text-xs font-bold
                      ${daysUntilExpiry <= 15 
                        ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400" 
                        : "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400"
                      }
                    `}>
                      {daysUntilExpiry} days
                    </span>
                    <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">{renewal.expiryDate}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
