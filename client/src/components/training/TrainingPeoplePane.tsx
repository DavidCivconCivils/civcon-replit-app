// Searchable list of active employees with a count of what needs attention for each. Picking one shows them alongside.
import { useState } from "react";
import { Search } from "lucide-react";
import { isOverdueStatus, type TrainingStats } from "./trainingStats";
import type { Employee } from "./trainingTypes";

const initials = (e: Employee) => `${e.firstName[0] ?? ""}${e.lastName[0] ?? ""}`.toUpperCase();

export function TrainingPeoplePane({ stats, selectedId, onSelect }: {
  stats: TrainingStats;
  selectedId: number | null;
  onSelect: (employee: Employee) => void;
}) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const people = stats.activeEmployees.filter(e =>
    !term || `${e.firstName} ${e.lastName} ${e.role}`.toLowerCase().includes(term),
  );

  const counts = (employee: Employee) => {
    const certs = stats.withStatus.filter(x => x.cert.employeeId === employee.id);
    return {
      overdue: certs.filter(x => isOverdueStatus(x.status)).length,
      soon: certs.filter(x => x.status === "Expiring Soon").length,
      missing: stats.missingRows.filter(m => m.employee.id === employee.id).length,
    };
  };

  return (
    <section className="glass-panel min-w-0 overflow-hidden" aria-label="Employees">
      <div className="relative border-b border-border/60 p-3">
        <Search className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or role..."
          aria-label="Search employees"
          className="w-full rounded-lg border border-border bg-background/70 py-2 pl-8 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          data-testid="input-search-people"
        />
      </div>
      {people.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">No employees found.</p>
      ) : (
        <ul className="max-h-[560px] divide-y divide-border/60 overflow-y-auto">
          {people.map(employee => {
            const c = counts(employee);
            return (
              <li key={employee.id}>
                <button
                  type="button"
                  onClick={() => onSelect(employee)}
                  aria-pressed={selectedId === employee.id}
                  className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/60 ${
                    selectedId === employee.id ? "bg-primary/10" : ""
                  }`}
                  data-testid={`person-row-${employee.id}`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                    {initials(employee)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{employee.firstName} {employee.lastName}</span>
                    <span className="block truncate text-xs text-muted-foreground">{employee.role}</span>
                  </span>
                  <span className="flex shrink-0 gap-1 text-[10px] font-bold">
                    {c.overdue > 0 && <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-700 dark:bg-red-900/30 dark:text-red-400" title="Overdue">{c.overdue}</span>}
                    {c.soon > 0 && <span className="rounded bg-orange-100 px-1.5 py-0.5 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400" title="Due in 30 days">{c.soon}</span>}
                    {c.missing > 0 && <span className="rounded border border-dashed border-red-400 px-1.5 py-0.5 text-red-700 dark:text-red-400" title="Missing required">{c.missing}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
