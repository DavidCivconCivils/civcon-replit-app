import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useParams, useSearch } from "wouter";
import { Project } from "@shared/schema";
import { usePermissions } from "@/hooks/usePermissions";
import ProjectListItem from "@/components/projects/ProjectListItem";
import ProjectForm from "@/components/projects/ProjectForm";
import ProjectDetailPanel from "@/components/projects/ProjectDetailPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Building2, Plus, Search } from "lucide-react";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "in progress", label: "In progress" },
  { value: "on hold", label: "On hold" },
  { value: "completed", label: "Completed" },
];

const DESKTOP_QUERY = "(min-width: 1024px)";

/** True at the lg breakpoint, where the list and detail sit side by side. */
function useIsDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(DESKTOP_QUERY);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
}

export default function Projects() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const routeParams = useParams<{ id?: string }>();
  const isDesktop = useIsDesktop();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("active");
  const [searchTerm, setSearchTerm] = useState("");
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const { can } = usePermissions();
  const canEditProjects = can("projects.edit");
  const canCreateProjects = can("projects.create");

  // ?new=true opens the create form; ?id=<n> selects a project (deep link + browser back on mobile).
  useEffect(() => {
    const params = new URLSearchParams(search);
    if (params.get("new") === "true") {
      setIsFormOpen(true);
      setLocation("/projects", { replace: true });
    }
  }, [search, setLocation]);
  const selectedId = Number(routeParams.id ?? new URLSearchParams(search).get("id")) || null;

  const { data: projects, isLoading } = useQuery<Project[]>({ queryKey: ["/api/projects"] });

  const counts = useMemo(() => {
    const byStatus: Record<string, number> = { all: projects?.length ?? 0 };
    projects?.forEach((p) => {
      byStatus[p.status] = (byStatus[p.status] ?? 0) + 1;
    });
    return byStatus;
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return (projects ?? []).filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      return !term || p.name.toLowerCase().includes(term) || p.contractNumber.toLowerCase().includes(term);
    });
  }, [projects, statusFilter, searchTerm]);

  // Derived from the list so the panel reflects edits after a refetch. On desktop the
  // first match is shown until the user picks one; on mobile the list stays on its own.
  const selectedProject =
    projects?.find((p) => p.id === selectedId) ?? (isDesktop ? filteredProjects[0] ?? null : null);

  // A deep link to a project outside the current filter widens the filter so it shows in the list.
  const selectedStatus = projects?.find((p) => p.id === selectedId)?.status;
  useEffect(() => {
    if (selectedStatus && statusFilter !== "all" && statusFilter !== selectedStatus) setStatusFilter("all");
    // only when the linked project changes, not when the user later changes the filter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, selectedStatus]);

  const selectProject = (project: Project) => setLocation(`/projects?id=${project.id}`);
  const clearSelection = () => setLocation("/projects");

  const openForm = (project: Project | null) => {
    setEditingProject(project);
    setIsFormOpen(true);
  };
  const closeForm = () => {
    setIsFormOpen(false);
    setEditingProject(null);
  };

  const projectForm = isFormOpen && (
    <ProjectForm
      key={editingProject?.id ?? "new"}
      project={editingProject || undefined}
      isOpen={isFormOpen}
      onClose={closeForm}
    />
  );

  const filtersActive = searchTerm.trim() !== "" || statusFilter !== "all";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground sm:text-3xl">
            <Building2 className="h-7 w-7 shrink-0 text-primary sm:h-8 sm:w-8" />
            <span className="truncate">Projects</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage and monitor your construction projects</p>
        </div>
        {canCreateProjects && (
          <Button className="shrink-0" onClick={() => openForm(null)}>
            <Plus className="mr-2 h-4 w-4" />
            New Project
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        {/* List: its own screen on mobile, a sticky column from lg up */}
        <aside
          className={`min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-7rem)] ${
            selectedProject ? "hidden" : "flex"
          }`}
        >
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search projects"
                placeholder="Search name or contract number"
                className="pl-9"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger aria-label="Filter by status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label} ({counts[o.value] ?? 0})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {filtersActive && (
              <p className="px-1 text-xs tabular-nums text-muted-foreground">
                Showing {filteredProjects.length} of {projects?.length ?? 0} projects
              </p>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-2 lg:overflow-y-auto lg:pr-1">
            {isLoading ? (
              [1, 2, 3, 4, 5].map((n) => <div key={n} className="glass-panel h-[4.25rem] animate-pulse rounded-xl" />)
            ) : filteredProjects.length > 0 ? (
              filteredProjects.map((project) => (
                <ProjectListItem
                  key={project.id}
                  project={project}
                  selected={project.id === selectedProject?.id}
                  onSelect={selectProject}
                />
              ))
            ) : (
              <div className="glass-panel rounded-xl p-6 text-center">
                <Building2 className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">No projects found</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {filtersActive
                    ? "Try adjusting your search or status filter."
                    : "Create your first project to start tracking your construction work."}
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* Detail: pushed over the list on mobile, always beside it from lg up */}
        <div className={`min-w-0 ${selectedProject ? "block" : "hidden lg:block"}`}>
          {selectedProject ? (
            <ProjectDetailPanel
              key={selectedProject.id}
              project={selectedProject}
              onBack={clearSelection}
              onEdit={canEditProjects ? openForm : undefined}
            />
          ) : isLoading ? (
            <div className="glass-panel h-64 animate-pulse" />
          ) : (
            <div className="glass-panel p-10 text-center">
              <Building2 className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
              <h2 className="text-lg font-semibold">
                {filteredProjects.length === 0 ? "No project to show" : "Select a project"}
              </h2>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                {filteredProjects.length === 0 && canCreateProjects && !filtersActive
                  ? "Use New Project to get started."
                  : "Pick a project from the list to see its orders, suppliers and delivery addresses."}
              </p>
            </div>
          )}
        </div>
      </div>

      {projectForm}
    </div>
  );
}
