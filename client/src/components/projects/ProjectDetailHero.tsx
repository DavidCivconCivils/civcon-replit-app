import { Project } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { formatCurrency, parseDateOnly } from "@/lib/utils";
import { ArrowLeft, Edit } from "lucide-react";
import { format } from "date-fns";

export function statusBadgeClass(status: string) {
  switch (status.toLowerCase()) {
    case "active":
      return "badge-soft-success";
    case "completed":
      return "badge-soft-info";
    case "on hold":
      return "badge-soft-warning";
    case "in progress":
      return "badge-soft-accent";
    default:
      return "badge-soft-neutral";
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

function getProgramme(project: Project) {
  const start = parseDateOnly(project.startDate);
  const end = parseDateOnly(project.endDate);
  if (!start || !end || end <= start) return null;
  const total = Math.round((end.getTime() - start.getTime()) / DAY_MS);
  const elapsed = Math.round((Date.now() - start.getTime()) / DAY_MS);
  const day = Math.min(Math.max(elapsed, 0), total);
  return { start, end, total, day, percent: Math.round((day / total) * 100) };
}

interface ProjectDetailHeroProps {
  project: Project;
  totalValue: number;
  requisitions: number;
  purchaseOrders: number;
  onBack: () => void;
  onEdit?: (project: Project) => void;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-white/60">{label}</div>
      <div className="text-xl font-bold tabular-nums">{value}</div>
    </div>
  );
}

export function ProjectDetailHero({
  project,
  totalValue,
  requisitions,
  purchaseOrders,
  onBack,
  onEdit,
}: ProjectDetailHeroProps) {
  const programme = getProgramme(project);

  return (
    <section className="relative overflow-hidden rounded-2xl bg-[hsl(222_30%_12%)] p-5 text-white sm:p-6">
      <div className="pointer-events-none absolute -left-16 -bottom-24 h-64 w-64 rounded-full bg-primary/50 blur-3xl" />
      <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-violet-500/30 blur-3xl" />

      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-white/70 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Projects
          </button>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{project.name}</h1>
          <p className="mt-1 font-mono text-sm text-white/60">Contract {project.contractNumber}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusBadgeClass(project.status)}`}>
            {project.status}
          </span>
          {onEdit && (
            <Button onClick={() => onEdit(project)}>
              <Edit className="mr-2 h-4 w-4" />
              Edit Project
            </Button>
          )}
        </div>
      </div>

      <div className="relative mt-6 flex flex-wrap items-end gap-x-10 gap-y-5">
        <div className="min-w-[220px] flex-1">
          {programme ? (
            <>
              <div className="mb-2 flex justify-between gap-3 text-xs text-white/60">
                <span>{format(programme.start, "d MMM yyyy")}</span>
                <span className="text-white/80">
                  Day {programme.day} of {programme.total} · {programme.percent}%
                </span>
                <span>{format(programme.end, "d MMM yyyy")}</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-white/15"
                role="progressbar"
                aria-label="Programme progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={programme.percent}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-violet-400"
                  style={{ width: `${programme.percent}%` }}
                />
              </div>
            </>
          ) : (
            <p className="text-sm text-white/60">
              {project.startDate ? "No end date set" : "No programme dates set"}
            </p>
          )}
        </div>
        <div className="flex gap-8">
          <Stat label="Total value" value={formatCurrency(totalValue)} />
          <Stat label="Requisitions" value={requisitions} />
          <Stat label="Purchase orders" value={purchaseOrders} />
        </div>
      </div>
    </section>
  );
}
