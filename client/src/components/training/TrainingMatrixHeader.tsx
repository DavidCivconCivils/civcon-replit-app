// Page header: navy hero with the actions, a live compliance summary and the view tabs.
import { Link } from "wouter";
import { format } from "date-fns";
import { GraduationCap, Calendar, Users, CheckCircle2, Award, Upload } from "lucide-react";
import { getCertificationStatus } from "@/lib/utils";
import { TRAINING_REPORT_HEADERS, daysBetween, toCsv } from "@shared/trainingImport";
import { Button } from "@/components/ui/button";
import type { TrainingStats } from "./trainingStats";
import type { ActiveView, Employee, EmployeeCertification } from "./trainingTypes";

export type EmployeeFilter = "all" | "expiring" | "expired" | "missing";

const HERO_BUTTON = "px-4 py-2 rounded-lg text-sm font-medium border border-white/20 bg-white/10 text-white hover:bg-white/20 transition-colors";

export function PageHeader({ activeView, setActiveView, onAddTraining, onAddEmployee, onImport, onViewEmployees, employees, certifications, stats }: {
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  onAddTraining?: () => void;
  onAddEmployee?: () => void;
  onImport?: () => void;
  onViewEmployees: (filter: EmployeeFilter) => void;
  employees: Employee[];
  certifications: EmployeeCertification[];
  stats: TrainingStats;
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

  const { inDatePct, inDateCount, withStatus, validCount, soonCount, overdueCount, missingRows, hasRequiredTypes, activeEmployees } = stats;
  const total = withStatus.length;

  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#161b29] p-5 text-white shadow-sm md:p-7">
      <div className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-blue-600/50 blur-3xl" />
      <div className="pointer-events-none absolute -right-5 -top-10 h-44 w-44 rounded-full bg-violet-500/35 blur-3xl" />

      <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight md:text-3xl">
            <GraduationCap className="h-8 w-8 shrink-0 md:h-9 md:w-9" />
            Training Matrix
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Manage employee certifications, track compliance, and schedule renewals
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onAddEmployee && (
            <button
              onClick={onAddEmployee}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-blue-500"
              data-testid="button-add-employee"
            >
              + Add Employee
            </button>
          )}
          {onAddTraining && (
            <button onClick={onAddTraining} className={HERO_BUTTON} data-testid="button-add-training">
              Add Certification
            </button>
          )}
          {onImport && (
            <button onClick={onImport} className={`${HERO_BUTTON} flex items-center gap-2`} data-testid="button-import-certifications">
              <Upload className="h-4 w-4" />
              Import Cards
            </button>
          )}
          <button onClick={handleGenerateReport} className={HERO_BUTTON} data-testid="button-generate-report">
            Generate Report
          </button>
        </div>
      </div>

      {total > 0 && (
        <div className="relative z-10 mt-5">
          <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
            <HeroStat label="Active employees" value={String(activeEmployees.length)} onClick={() => onViewEmployees("all")} testId="kpi-employees" />
            <HeroStat
              label="Certificates in date"
              value={inDatePct === null ? "–" : `${inDatePct}%`}
              hint={`${inDateCount} of ${total}`}
              tone={inDatePct !== null && inDatePct < 90 ? "warning" : "neutral"}
              testId="kpi-in-date"
            />
            <HeroStat label="Due in 30 days" value={String(soonCount)} tone={soonCount > 0 ? "warning" : "neutral"} onClick={() => onViewEmployees("expiring")} testId="kpi-expiring" />
            <HeroStat label="Overdue" value={String(overdueCount)} hint="Expired, revoked or suspended" tone={overdueCount > 0 ? "danger" : "neutral"} onClick={() => onViewEmployees("expired")} testId="kpi-overdue" />
            {hasRequiredTypes && (
              <HeroStat label="Missing required" value={String(missingRows.length)} tone={missingRows.length > 0 ? "danger" : "neutral"} onClick={() => onViewEmployees("missing")} testId="kpi-missing" />
            )}
          </div>
          <div
            className="mt-3 flex h-2 gap-px overflow-hidden rounded-full bg-white/15"
            role="img"
            aria-label={`${validCount} valid, ${soonCount} due in 30 days, ${overdueCount} overdue`}
          >
            <div className="bg-green-500" style={{ flex: validCount }} />
            <div className="bg-orange-500" style={{ flex: soonCount }} />
            <div className="bg-red-500" style={{ flex: overdueCount }} />
          </div>
        </div>
      )}

      <div className="relative z-10 mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-white/10 p-1" role="tablist" aria-label="Training views">
          <ViewTab label="Dashboard" icon={<CheckCircle2 className="h-4 w-4" />} active={activeView === "dashboard"} onClick={() => setActiveView("dashboard")} />
          <ViewTab label="Employees" icon={<Users className="h-4 w-4" />} active={activeView === "employees"} onClick={() => setActiveView("employees")} />
          <ViewTab label="Certifications" icon={<Award className="h-4 w-4" />} active={activeView === "certifications"} onClick={() => setActiveView("certifications")} />
        </div>
        <Link href="/management-calendar">
          <Button variant="outline" size="sm" className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white">
            <Calendar className="mr-2 h-4 w-4" />
            View Calendar
          </Button>
        </Link>
      </div>
    </div>
  );
}

function HeroStat({ label, value, hint, tone = "neutral", onClick, testId }: {
  label: string;
  value: string;
  hint?: string;
  tone?: "neutral" | "warning" | "danger";
  onClick?: () => void;
  testId: string;
}) {
  const valueColor = { neutral: "text-white", warning: "text-orange-300", danger: "text-red-300" }[tone];
  const body = (
    <>
      <span className="block text-[11px] uppercase tracking-wider text-slate-400">{label}</span>
      <span className={`block text-2xl font-bold tabular-nums ${valueColor}`}>{value}</span>
      {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
    </>
  );
  const cls = "min-w-[8.5rem] flex-1 rounded-lg px-3 py-2 text-left";
  return onClick ? (
    <button onClick={onClick} className={`${cls} transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60`} data-testid={testId}>
      {body}
    </button>
  ) : (
    <div className={cls} data-testid={testId}>{body}</div>
  );
}

function ViewTab({ label, icon, active, onClick }: { label: string; icon: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
        active ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"
      }`}
      data-testid={`button-view-${label.toLowerCase().replace(" ", "-")}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
