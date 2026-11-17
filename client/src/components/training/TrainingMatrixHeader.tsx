import { Link } from "wouter";
import { format } from "date-fns";
import { GraduationCap, Calendar, Users, CheckCircle2, Award, Upload } from "lucide-react";
import { getCertificationStatus } from "@/lib/utils";
import { TRAINING_REPORT_HEADERS, daysBetween, toCsv } from "@shared/trainingImport";
import { Button } from "@/components/ui/button";
import type { ActiveView, Employee, EmployeeCertification } from "./trainingTypes";

export function PageHeader({ activeView, setActiveView, onAddTraining, onAddEmployee, onImport, employees, certifications }: { 
  activeView: ActiveView; 
  setActiveView: (view: ActiveView) => void;
  onAddTraining?: () => void;
  onAddEmployee?: () => void;
  onImport?: () => void;
  employees: Employee[];
  certifications: EmployeeCertification[];
}) {
  // Same columns the import accepts, so the report can be edited and re-imported.
  const handleGenerateReport = () => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const roles = new Map(employees.map(emp => [emp.id, emp.role]));
    const employeeStatus = new Map(employees.map(emp => [emp.id, emp.status === 'active' ? 'Active' : 'Inactive']));
    const rows = certifications
      .map(cert => [
        `${cert.employee?.firstName ?? ''} ${cert.employee?.lastName ?? ''}`.trim(),
        roles.get(cert.employeeId) || '',
        cert.certificationType?.scheme || '',
        cert.certificationType?.category || '',
        cert.certificationType?.variant || '',
        cert.certificateNumber || '',
        cert.issueDate,
        cert.expiryDate,
        getCertificationStatus(cert),
        daysBetween(today, cert.expiryDate),
        cert.notes || '',
        employeeStatus.get(cert.employeeId) || (cert.employee?.status === 'active' ? 'Active' : 'Inactive'),
      ])
      .sort((a, b) =>
        String(a[0]).localeCompare(String(b[0])) ||
        String(a[2]).localeCompare(String(b[2])) ||
        String(a[3]).localeCompare(String(b[3]))
      );

    // "Employee Status" is not an import column, so the report still re-imports cleanly.
    const csvContent = toCsv([[...TRAINING_REPORT_HEADERS, "Employee Status"], ...rows]);
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `training-matrix-report-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white dark:bg-muted rounded-2xl shadow-sm border border-border dark:border-border p-6 md:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <h1 className="text-4xl font-black text-foreground dark:text-white flex items-center gap-4">
            <GraduationCap className="h-12 w-12" />
            Training Matrix
          </h1>
          <p className="text-muted-foreground dark:text-muted-foreground mt-3 text-base leading-relaxed">
            Manage employee certifications, track compliance, and schedule renewals
          </p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3">
          {onAddEmployee && (
          <button 
            onClick={onAddEmployee}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-md"
            data-testid="button-add-employee"
          >
            + Add Employee
          </button>
          )}
          {onAddTraining && (
          <button 
            onClick={onAddTraining}
            className="px-4 py-2.5 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:border-border dark:hover:border-border hover:bg-muted dark:hover:bg-muted/50 rounded-lg font-medium"
            data-testid="button-add-training"
          >
            Add Certification
          </button>
          )}
          {onImport && (
          <button 
            onClick={onImport}
            className="px-4 py-2.5 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:border-border dark:hover:border-border hover:bg-muted dark:hover:bg-muted/50 rounded-lg font-medium flex items-center justify-center gap-2"
            data-testid="button-import-certifications"
          >
            <Upload className="h-4 w-4" />
            Import Cards
          </button>
          )}
          <button 
            onClick={handleGenerateReport}
            className="px-4 py-2.5 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:border-border dark:hover:border-border hover:bg-muted dark:hover:bg-muted/50 rounded-lg font-medium"
            data-testid="button-generate-report"
          >
            Generate Report
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-1 border-t border-border dark:border-border pt-6">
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
        <Link href="/management-calendar">
          <Button variant="outline" size="sm" className="ml-auto">
            <Calendar className="h-4 w-4 mr-2" />
            View Calendar
          </Button>
        </Link>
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
          : "text-muted-foreground dark:text-muted-foreground hover:text-foreground dark:hover:text-muted-foreground"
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
