// Training dashboard: a worklist of certificates needing attention, with KPI tiles.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Mail } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { getCertificationStatus, getCertificationStatusConfig } from "@/lib/utils";
import { daysUntilExpiry, missingRequiredTypes } from "@shared/expiry";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ExpiryDateDisplay } from "./ExpiryDateDisplay";
import type { CertificationType, Employee, EmployeeCertification } from "./trainingTypes";

type AttentionFilter = "all" | "overdue" | "soon" | "missing";

const daysUntil = (date: string) => daysUntilExpiry(date) ?? 0;

export function DashboardView({ employees, certifications, certificationTypes, onAddTraining, onViewEmployees, onEmployeeClick }: {
  employees: Employee[];
  certifications: EmployeeCertification[];
  certificationTypes: CertificationType[];
  onAddTraining?: () => void;
  onViewEmployees: (filter: "all" | "expiring" | "expired" | "missing") => void;
  onEmployeeClick: (employee: Employee) => void;
}) {
  const { user } = useAuth();
  const { can } = usePermissions();
  const { toast } = useToast();
  const isAdmin = can("training.send_reminders");

  const [attentionFilter, setAttentionFilter] = useState<AttentionFilter>("all");
  const [showAll, setShowAll] = useState(false);
  const [remindTarget, setRemindTarget] = useState<Employee | null>(null);

  // Only active employees count towards stats and the worklist
  const activeEmployees = employees.filter(emp => emp.status === 'active');
  const activeEmployeeIds = new Set(activeEmployees.map(emp => emp.id));
  const activeCertifications = certifications.filter(cert => activeEmployeeIds.has(cert.employeeId));

  const withStatus = activeCertifications.map(cert => ({ cert, status: getCertificationStatus(cert) }));
  const isOverdue = (s: string) => s === 'Expired' || s === 'Revoked' || s === 'Suspended';

  const overdueCount = withStatus.filter(x => isOverdue(x.status)).length;
  const soonCount = withStatus.filter(x => x.status === 'Expiring Soon').length;
  const inDateCount = withStatus.length - overdueCount;
  const inDatePct = withStatus.length === 0 ? null : Math.round((inDateCount / withStatus.length) * 100);

  // Worklist: everything that needs action, most urgent first
  const attention = withStatus
    .filter(x => isOverdue(x.status) || x.status === 'Expiring Soon')
    .sort((a, b) => new Date(a.cert.expiryDate).getTime() - new Date(b.cert.expiryDate).getTime());
  const filteredAttention = attention.filter(x =>
    attentionFilter === "all" ? true : attentionFilter === "overdue" ? isOverdue(x.status) : x.status === 'Expiring Soon'
  );
  const VISIBLE_ROWS = 8;
  const visibleAttention = showAll ? filteredAttention : filteredAttention.slice(0, VISIBLE_ROWS);

  // Required certification types an active employee holds no certificate for at all.
  const hasRequiredTypes = certificationTypes.some(t => t.isRequired);
  const missingRows = activeEmployees.flatMap(employee =>
    missingRequiredTypes(activeCertifications.filter(c => c.employeeId === employee.id), certificationTypes)
      .map(type => ({ employee, type }))
  );
  const showingMissing = attentionFilter === "missing";
  const visibleMissing = showAll ? missingRows : missingRows.slice(0, VISIBLE_ROWS);

  // Coverage: share of certificates in date, per certification type (weakest first)
  const coverage = certificationTypes
    .map(type => {
      const certs = withStatus.filter(x => x.cert.certificationTypeId === type.id);
      const ok = certs.filter(x => !isOverdue(x.status)).length;
      return { type, total: certs.length, ok };
    })
    .filter(c => c.total > 0)
    .sort((a, b) => a.ok / a.total - b.ok / b.total || b.total - a.total)
    .slice(0, 6);

  const reminderMutation = useMutation({
    mutationFn: async (employeeId: number) => {
      await apiRequest("POST", `/api/training/employees/${employeeId}/send-reminder`, null);
    },
    onSuccess: () => {
      toast({
        title: "Reminder sent",
        description: remindTarget ? `Email sent to ${remindTarget.firstName} ${remindTarget.lastName}.` : undefined,
      });
      setRemindTarget(null);
    },
    onError: (error: Error) => {
      toast({ title: "Could not send reminder", description: error.message, variant: "destructive" });
      setRemindTarget(null);
    },
  });

  if (certificationTypes.length === 0) {
    return (
      <div className="bg-card border border-border rounded-lg">
        <EmptyState
          icon="🎓"
          title="No certification types yet"
          description="Add the certifications your team needs to hold. You can set how long each one stays valid."
          actionLabel="Add certification"
          onAction={onAddTraining}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI strip: each tile jumps to the matching employee list */}
      <div className={`grid grid-cols-2 ${hasRequiredTypes ? "lg:grid-cols-5" : "lg:grid-cols-4"} bg-card border border-border rounded-lg divide-x divide-y lg:divide-y-0 divide-border overflow-hidden`}>
        <Kpi
          label="Active employees"
          value={String(activeEmployees.length)}
          hint="In the matrix"
          onClick={() => onViewEmployees("all")}
          testId="kpi-employees"
        />
        <Kpi
          label="Certificates in date"
          value={inDatePct === null ? "–" : `${inDatePct}%`}
          hint={`${inDateCount} of ${withStatus.length}`}
          tone={inDatePct !== null && inDatePct < 90 ? "warning" : "ok"}
          testId="kpi-in-date"
        />
        <Kpi
          label="Due in 30 days"
          value={String(soonCount)}
          hint="Book renewals now"
          tone={soonCount > 0 ? "warning" : "ok"}
          onClick={() => onViewEmployees("expiring")}
          testId="kpi-expiring"
        />
        <Kpi
          label="Overdue"
          value={String(overdueCount)}
          hint="Expired, revoked or suspended"
          tone={overdueCount > 0 ? "danger" : "ok"}
          onClick={() => onViewEmployees("expired")}
          testId="kpi-overdue"
        />
        {hasRequiredTypes && (
          <Kpi
            label="Missing required"
            value={String(missingRows.length)}
            hint="Required training never recorded"
            tone={missingRows.length > 0 ? "danger" : "ok"}
            onClick={() => onViewEmployees("missing")}
            testId="kpi-missing"
          />
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Needs attention worklist */}
        <section className="xl:col-span-2 bg-card border border-border rounded-lg" aria-labelledby="needs-attention-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border">
            <div>
              <h2 id="needs-attention-heading" className="text-base font-semibold text-foreground">Needs attention</h2>
              <p className="text-xs text-muted-foreground">Most urgent first</p>
            </div>
            <div className="inline-flex rounded-md border border-border p-0.5 text-sm" role="group" aria-label="Filter worklist">
              {([
                ["all", `All (${attention.length})`],
                ["overdue", `Overdue (${overdueCount})`],
                ["soon", `Due soon (${soonCount})`],
                ...(hasRequiredTypes ? [["missing", `Missing (${missingRows.length})`] as [AttentionFilter, string]] : []),
              ] as [AttentionFilter, string][]).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => { setAttentionFilter(key); setShowAll(false); }}
                  className={`px-3 py-1 rounded transition-colors ${
                    attentionFilter === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                  aria-pressed={attentionFilter === key}
                  data-testid={`filter-attention-${key}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {showingMissing ? (
            missingRows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <CheckCircle2 className="h-8 w-8 text-green-600" />
                <p className="font-medium text-foreground">No missing training</p>
                <p className="text-sm text-muted-foreground">Every active employee holds each required certification.</p>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {visibleMissing.map(({ employee, type }) => (
                    <li
                      key={`${employee.id}-${type.id}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 cursor-pointer"
                      onClick={() => onEmployeeClick(employee)}
                      data-testid={`missing-row-${employee.id}-${type.id}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-foreground truncate">
                          {employee.firstName} {employee.lastName}
                          <span className="font-normal text-muted-foreground"> · {employee.role}</span>
                        </p>
                        <p className="text-sm text-muted-foreground truncate">{type.name}</p>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-xs font-medium border bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-900">
                        Missing
                      </span>
                    </li>
                  ))}
                </ul>
                {missingRows.length > VISIBLE_ROWS && (
                  <div className="px-4 py-2.5 border-t border-border text-center">
                    <Button variant="link" size="sm" onClick={() => setShowAll(!showAll)} data-testid="button-toggle-all-missing">
                      {showAll ? "Show fewer" : `Show all ${missingRows.length}`}
                    </Button>
                  </div>
                )}
              </>
            )
          ) : filteredAttention.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <CheckCircle2 className="h-8 w-8 text-green-600" />
              <p className="font-medium text-foreground">Nothing needs attention</p>
              <p className="text-sm text-muted-foreground">Every certificate in this view is in date.</p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {visibleAttention.map(({ cert, status }) => {
                  const config = getCertificationStatusConfig(status);
                  const days = daysUntil(cert.expiryDate);
                  const employee = employees.find(e => e.id === cert.employeeId) ?? cert.employee;
                  return (
                    <li
                      key={cert.id}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 cursor-pointer"
                      onClick={() => onEmployeeClick(employee)}
                      data-testid={`attention-row-${cert.id}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-foreground truncate">
                          {cert.employee.firstName} {cert.employee.lastName}
                          <span className="font-normal text-muted-foreground"> · {cert.employee.role}</span>
                        </p>
                        <p className="text-sm text-muted-foreground truncate">{cert.certificationType?.name}</p>
                      </div>
                      <div className="hidden sm:block text-right text-sm shrink-0">
                        <ExpiryDateDisplay date={cert.expiryDate} />
                        <p className="text-xs text-muted-foreground">
                          {days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? "Today" : `In ${days}d`}
                        </p>
                      </div>
                      <span className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium border ${config.bgColor} ${config.textColor} ${config.borderColor} ${config.darkBgColor} ${config.darkTextColor}`}>
                        {config.label}
                      </span>
                      {isAdmin && employee.email && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="shrink-0"
                          onClick={(e) => { e.stopPropagation(); setRemindTarget(employee); }}
                          aria-label={`Send reminder to ${employee.firstName} ${employee.lastName}`}
                          data-testid={`button-remind-${cert.id}`}
                        >
                          <Mail className="h-4 w-4 sm:mr-1.5" />
                          <span className="hidden sm:inline">Remind</span>
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {filteredAttention.length > VISIBLE_ROWS && (
                <div className="px-4 py-2.5 border-t border-border text-center">
                  <Button variant="link" size="sm" onClick={() => setShowAll(!showAll)} data-testid="button-toggle-all-attention">
                    {showAll ? "Show fewer" : `Show all ${filteredAttention.length}`}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Coverage by certification */}
        <section className="bg-card border border-border rounded-lg" aria-labelledby="coverage-heading">
          <div className="px-4 py-3 border-b border-border">
            <h2 id="coverage-heading" className="text-base font-semibold text-foreground">Coverage by certification</h2>
            <p className="text-xs text-muted-foreground">Weakest first</p>
          </div>
          {coverage.length === 0 ? (
            <p className="px-4 py-8 text-sm text-center text-muted-foreground">No certificates recorded yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {coverage.map(({ type, total, ok }) => {
                const pct = Math.round((ok / total) * 100);
                const bar = pct === 100 ? "bg-green-600" : pct >= 80 ? "bg-amber-500" : "bg-red-600";
                return (
                  <li key={type.id} className="px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-medium text-foreground truncate">{type.name}</p>
                      <p className="text-xs text-muted-foreground shrink-0">{ok}/{total} in date</p>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${type.name} in date`}>
                      <div className={`h-full ${bar}`} style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <AlertDialog open={!!remindTarget} onOpenChange={(open) => { if (!open) setRemindTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send certification reminder?</AlertDialogTitle>
            <AlertDialogDescription>
              {remindTarget && `This emails ${remindTarget.firstName} ${remindTarget.lastName} (${remindTarget.email}) a summary of their expiring and expired certificates.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => remindTarget && reminderMutation.mutate(remindTarget.id)}
              disabled={reminderMutation.isPending}
              data-testid="button-confirm-remind"
            >
              {reminderMutation.isPending ? "Sending…" : "Send reminder"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Kpi({ label, value, hint, tone = "neutral", onClick, testId }: {
  label: string;
  value: string;
  hint: string;
  tone?: "neutral" | "ok" | "warning" | "danger";
  onClick?: () => void;
  testId: string;
}) {
  const valueColor = {
    neutral: "text-foreground",
    ok: "text-foreground",
    warning: "text-orange-600 dark:text-orange-400",
    danger: "text-red-600 dark:text-red-400",
  }[tone];

  const body = (
    <>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`text-3xl font-semibold tabular-nums mt-1 ${valueColor}`}>{value}</p>
      <p className="text-xs text-muted-foreground mt-1">{hint}</p>
    </>
  );

  return onClick ? (
    <button
      onClick={onClick}
      className="text-left p-4 hover:bg-muted/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      data-testid={testId}
    >
      {body}
    </button>
  ) : (
    <div className="p-4" data-testid={testId}>{body}</div>
  );
}

export function EmptyState({ 
  icon, 
  title, 
  description, 
  actionLabel, 
  onAction 
}: {
  icon: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4">
      <div className="mb-8">
        <div className="w-32 h-32 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center shadow-md">
          <span className="text-6xl">{icon}</span>
        </div>
      </div>
      
      <h3 className="text-2xl font-bold text-foreground dark:text-white mb-3">
        {title}
      </h3>
      
      <p className="text-base text-muted-foreground dark:text-muted-foreground text-center max-w-md mb-8 leading-relaxed">
        {description}
      </p>
      
      {actionLabel && onAction && (
      <button 
        onClick={onAction}
        className="px-8 py-3.5 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:border-border dark:hover:border-border hover:bg-muted dark:hover:bg-muted/50 rounded-xl font-semibold text-lg"
      >
        {actionLabel}
      </button>
      )}
    </div>
  );
}
