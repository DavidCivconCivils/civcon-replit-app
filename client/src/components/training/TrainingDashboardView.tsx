// Training dashboard: the worklist, coverage and next 30 days. On wide screens the people list and the
// selected employee sit beside them (the `detail` slot); on narrow screens clicking opens the drawer instead.
import type { ReactNode } from "react";
import type { TrainingStats } from "./trainingStats";
import { TrainingCoverage } from "./TrainingCoverage";
import { TrainingNextThirtyDays } from "./TrainingNextThirtyDays";
import { TrainingPeoplePane } from "./TrainingPeoplePane";
import { TrainingWorklist } from "./TrainingWorklist";
import type { CertificationType, Employee } from "./trainingTypes";

export function DashboardView({ employees, certificationTypes, stats, selectedEmployeeId, detail, onAddTraining, onEmployeeClick }: {
  employees: Employee[];
  certificationTypes: CertificationType[];
  stats: TrainingStats;
  selectedEmployeeId: number | null;
  /** Inline employee panel, given on wide screens only. */
  detail?: ReactNode;
  onAddTraining?: () => void;
  onEmployeeClick: (employee: Employee) => void;
}) {
  if (certificationTypes.length === 0) {
    return (
      <div className="glass-panel">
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

  const worklist = <TrainingWorklist employees={employees} stats={stats} onEmployeeClick={onEmployeeClick} />;

  if (detail) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-[240px_minmax(0,1fr)_280px] items-start gap-4">
          <TrainingPeoplePane stats={stats} selectedId={selectedEmployeeId} onSelect={onEmployeeClick} />
          <div className="min-w-0">{detail}</div>
          <div className="min-w-0 space-y-4">
            <TrainingNextThirtyDays withStatus={stats.withStatus} />
            <TrainingCoverage coverage={stats.coverage} />
          </div>
        </div>
        {worklist}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {worklist}
      <div className="grid gap-4 md:grid-cols-2">
        <TrainingCoverage coverage={stats.coverage} />
        <TrainingNextThirtyDays withStatus={stats.withStatus} />
      </div>
    </div>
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
