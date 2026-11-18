import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { getCertificationStatus } from "@/lib/utils";
import { missingRequiredTypes } from "@shared/expiry";
import { EmptyState } from "./TrainingDashboardView";
import type { CertificationType, Employee, EmployeeCertification } from "./trainingTypes";

export function EmployeesView({ employees, certifications, certificationTypes, showInactive, setShowInactive, searchTerm, setSearchTerm, statusFilter, setStatusFilter, onAddEmployee, onEmployeeClick, selectedId, detail }: {
  employees: Employee[];
  certifications: EmployeeCertification[];
  certificationTypes: CertificationType[];
  showInactive: boolean;
  setShowInactive: (show: boolean) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  statusFilter: string;
  setStatusFilter: (filter: string) => void;
  onAddEmployee?: () => void;
  onEmployeeClick: (employee: Employee) => void;
  selectedId?: number | null;
  /** Inline employee panel shown beside the table (wide screens only). */
  detail?: ReactNode;
}) {
  // Inactive employees are hidden (and left out of every status filter) unless "Show inactive" is on,
  // so the counts here match the dashboard.
  const inactiveCount = employees.filter(emp => emp.status !== "active").length;
  const pool = showInactive ? employees : employees.filter(emp => emp.status === "active");

  const filteredEmployees = pool.filter(emp => {
    const matchesSearch = 
      emp.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.lastName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.role.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (!matchesSearch) return false;
    
    if (statusFilter === "all") return true;
    
    const empCerts = certifications.filter(c => c.employeeId === emp.id);
    
    if (statusFilter === "compliant") {
      // Compliant means nothing expired AND no required training missing (an empty record is not compliant
      // when something is required).
      return missingRequiredTypes(empCerts, certificationTypes).length === 0 && empCerts.every(cert => {
        const status = getCertificationStatus(cert);
        return status === 'Valid' || status === 'Expiring Soon';
      });
    }

    if (statusFilter === "missing") {
      return missingRequiredTypes(empCerts, certificationTypes).length > 0;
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

  const list = (
    <div className="space-y-4">
      <div className="glass-panel p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2 lg:col-span-3 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search employee name or role..."
              className="w-full pl-12 pr-4 py-2.5 bg-background/70 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              data-testid="input-search-employees"
            />
          </div>
          <select
            className="px-4 py-2.5 border border-border rounded-xl bg-background/70 text-foreground focus:border-primary focus:outline-none"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            data-testid="select-status-filter"
          >
            <option value="all">All Statuses</option>
            <option value="compliant">Compliant Only</option>
            <option value="expiring">Expiring Soon</option>
            <option value="expired">Expired, Revoked or Suspended</option>
            {certificationTypes.some(t => t.isRequired) && <option value="missing">Missing Required Training</option>}
          </select>
        </div>
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-muted-foreground dark:text-muted-foreground font-medium">
            Showing <span className="font-bold text-foreground dark:text-white">{filteredEmployees.length}</span> of <span className="font-bold text-foreground dark:text-white">{pool.length}</span> employees
          </p>
          {inactiveCount > 0 && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                data-testid="toggle-show-inactive-employees"
              />
              Show inactive ({inactiveCount})
            </label>
          )}
          {employees.length === 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground dark:text-muted-foreground">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
              <span>Add employees to get started</span>
            </div>
          )}
        </div>
      </div>

      <div className="glass-panel overflow-hidden">
        {filteredEmployees.length === 0 ? (
          <EmptyState
            icon="👥"
            title="No employees found"
            description="Add employees to begin tracking their certifications and training compliance."
            actionLabel={onAddEmployee ? "Add Employee" : undefined}
            onAction={onAddEmployee}
          />
        ) : (
          <div className="table-container-responsive overflow-x-auto max-h-[70vh] overflow-y-auto">
            <table className="w-full min-w-[640px]">
              <thead className="bg-muted dark:bg-muted border-b-2 border-border dark:border-border">
                <tr>
                  <th className="sticky left-0 top-0 z-20 bg-muted dark:bg-muted text-left px-6 py-4 text-xs font-bold text-foreground dark:text-muted-foreground uppercase tracking-wider min-w-[200px]">Employee</th>
                  <th className="sticky top-0 z-10 bg-muted dark:bg-muted text-left px-6 py-4 text-xs font-bold text-foreground dark:text-muted-foreground uppercase tracking-wider min-w-[140px]">Role</th>
                  <th className="sticky top-0 z-10 bg-muted dark:bg-muted text-center px-6 py-4 text-xs font-bold text-foreground dark:text-muted-foreground uppercase tracking-wider min-w-[120px]">Status</th>
                  <th className="sticky top-0 z-10 bg-muted dark:bg-muted text-center px-6 py-4 text-xs font-bold text-foreground dark:text-muted-foreground uppercase tracking-wider min-w-[140px]">Certifications</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((employee) => {
                  const empCerts = certifications.filter(c => c.employeeId === employee.id);
                  const isInactive = employee.status !== "active";
                  const missingCount = isInactive ? 0 : missingRequiredTypes(empCerts, certificationTypes).length;
                  return (
                    <tr
                      key={employee.id}
                      className={`group border-b border-border/60 hover:bg-primary/10 cursor-pointer transition-colors ${isInactive ? "opacity-60" : ""} ${selectedId === employee.id ? "bg-primary/10" : ""}`}
                      onClick={() => onEmployeeClick(employee)}
                      data-testid={`employee-row-${employee.id}`}
                    >
                      <td className={`sticky left-0 z-10 px-6 py-4 min-w-[200px] ${selectedId === employee.id ? "bg-blue-50 dark:bg-slate-800" : "bg-white dark:bg-muted"} group-hover:bg-blue-50 dark:group-hover:bg-slate-800`}>
                        <div>
                          <p className="font-semibold text-foreground dark:text-white">{employee.firstName} {employee.lastName}</p>
                          <p className="text-sm text-muted-foreground dark:text-muted-foreground">{employee.employeeNumber}</p>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-foreground dark:text-white font-medium">{employee.role}</td>
                      <td className="px-6 py-4 text-center">
                        <span className={`px-3 py-1.5 rounded-full text-xs font-bold ${
                          isInactive
                            ? "bg-muted text-muted-foreground border border-border"
                            : "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
                        }`}>
                          {isInactive ? "Inactive" : "Active"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-2xl font-black text-foreground dark:text-white">{empCerts.length}</span>
                        {missingCount > 0 && (
                          <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400">
                            {missingCount} missing
                          </span>
                        )}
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

  if (!detail) return list;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(380px,440px)] items-start gap-4">
      {list}
      <div className="min-w-0">{detail}</div>
    </div>
  );
}
