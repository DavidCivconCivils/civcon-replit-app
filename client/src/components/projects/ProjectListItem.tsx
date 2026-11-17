import { Project } from "@shared/schema";
import { cn } from "@/lib/utils";
import { ProjectStatusBadge, statusDotClass } from "./projectUtils";
import { usePendingRequisitions } from "./useProjectCounts";

interface ProjectListItemProps {
  project: Project;
  selected: boolean;
  onSelect: (project: Project) => void;
}

/** One row of the projects list. Fixed two-line layout so it never reflows. */
export default function ProjectListItem({ project, selected, onSelect }: ProjectListItemProps) {
  const { data: pending = 0 } = usePendingRequisitions(project.id);

  return (
    <button
      type="button"
      onClick={() => onSelect(project)}
      aria-current={selected ? "true" : undefined}
      data-testid={`project-row-${project.id}`}
      className={cn(
        "glass-panel flex w-full min-w-0 items-start gap-3 rounded-xl p-3 text-left transition-shadow",
        "hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected && "ring-2 ring-primary",
      )}
    >
      <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", statusDotClass(project.status))} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words text-sm font-semibold leading-snug text-foreground">
          {project.name}
        </span>
        <span className="mt-1.5 flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate font-mono text-xs text-muted-foreground" title={project.contractNumber}>
            {project.contractNumber}
          </span>
          <ProjectStatusBadge status={project.status} />
        </span>
      </span>
      {pending > 0 && (
        <span
          className="flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold leading-none tabular-nums text-destructive-foreground"
          aria-label={`${pending} pending requisitions`}
          title={`${pending} pending requisitions`}
        >
          {pending}
        </span>
      )}
    </button>
  );
}
