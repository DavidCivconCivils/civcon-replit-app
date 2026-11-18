// "Needs attention" worklist: certificates that are overdue or due soon, plus required training never recorded.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Mail } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { getCertificationStatusConfig } from "@/lib/utils";
import { daysUntilExpiry } from "@shared/expiry";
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
import { isOverdueStatus, type TrainingStats } from "./trainingStats";
import type { Employee } from "./trainingTypes";

type AttentionFilter = "all" | "overdue" | "soon" | "missing";

const VISIBLE_ROWS = 8;

export function TrainingWorklist({ employees, stats, onEmployeeClick }: {
  employees: Employee[];
  stats: TrainingStats;
  onEmployeeClick: (employee: Employee) => void;
}) {
  const { can } = usePermissions();
  const { toast } = useToast();
  const canRemind = can("training.send_reminders");

  const [filter, setFilter] = useState<AttentionFilter>("all");
  const [showAll, setShowAll] = useState(false);
  const [remindTarget, setRemindTarget] = useState<Employee | null>(null);

  const { attention, overdueCount, soonCount, missingRows, hasRequiredTypes } = stats;
  const filtered = attention.filter(x =>
    filter === "all" ? true : filter === "overdue" ? isOverdueStatus(x.status) : x.status === "Expiring Soon",
  );
  const visible = showAll ? filtered : filtered.slice(0, VISIBLE_ROWS);
  const visibleMissing = showAll ? missingRows : missingRows.slice(0, VISIBLE_ROWS);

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

  const options: [AttentionFilter, string][] = [
    ["all", `All (${attention.length})`],
    ["overdue", `Overdue (${overdueCount})`],
    ["soon", `Due soon (${soonCount})`],
    ...(hasRequiredTypes ? [["missing", `Missing (${missingRows.length})`] as [AttentionFilter, string]] : []),
  ];

  const emptyState = (title: string, text: string) => (
    <div className="flex flex-col items-center gap-2 py-12 text-center">
      <CheckCircle2 className="h-8 w-8 text-green-600" />
      <p className="font-medium text-foreground">{title}</p>
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );

  const showAllToggle = (count: number, testId: string) =>
    count > VISIBLE_ROWS && (
      <div className="px-4 py-2.5 border-t border-border/60 text-center">
        <Button variant="link" size="sm" onClick={() => setShowAll(!showAll)} data-testid={testId}>
          {showAll ? "Show fewer" : `Show all ${count}`}
        </Button>
      </div>
    );

  return (
    <section className="glass-panel min-w-0" aria-labelledby="needs-attention-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border/60">
        <div>
          <h2 id="needs-attention-heading" className="text-base font-semibold text-foreground">Needs attention</h2>
          <p className="text-xs text-muted-foreground">Most urgent first</p>
        </div>
        <div className="inline-flex max-w-full overflow-x-auto rounded-md border border-border p-0.5 text-sm" role="group" aria-label="Filter worklist">
          {options.map(([key, label]) => (
            <button
              key={key}
              onClick={() => { setFilter(key); setShowAll(false); }}
              className={`px-3 py-1 rounded whitespace-nowrap transition-colors ${
                filter === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
              aria-pressed={filter === key}
              data-testid={`filter-attention-${key}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filter === "missing" ? (
        missingRows.length === 0 ? (
          emptyState("No missing training", "Every active employee holds each required certification.")
        ) : (
          <>
            <ul className="divide-y divide-border/60">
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
                  <span className="shrink-0 px-2 py-0.5 rounded-full text-xs font-medium border border-dashed border-red-400 text-red-700 dark:text-red-400">
                    Missing
                  </span>
                </li>
              ))}
            </ul>
            {showAllToggle(missingRows.length, "button-toggle-all-missing")}
          </>
        )
      ) : filtered.length === 0 ? (
        emptyState("Nothing needs attention", "Every certificate in this view is in date.")
      ) : (
        <>
          <ul className="divide-y divide-border/60">
            {visible.map(({ cert, status }) => {
              const config = getCertificationStatusConfig(status);
              const days = daysUntilExpiry(cert.expiryDate) ?? 0;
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
                  {canRemind && employee.email && (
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
          {showAllToggle(filtered.length, "button-toggle-all-attention")}
        </>
      )}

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
    </section>
  );
}
