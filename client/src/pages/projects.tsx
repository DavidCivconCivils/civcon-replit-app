import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import { Project } from "@shared/schema";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/useAuth";
import ProjectCard from "@/components/projects/ProjectCard";
import ProjectForm from "@/components/projects/ProjectForm";
import ProjectDetailView from "@/components/projects/ProjectDetailView";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, Filter, Building2, FolderOpen, Clock, CheckCircle } from "lucide-react";

export default function Projects() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const { user } = useAuth();
  const { can } = usePermissions();
  const canEditProjects = can("projects.edit");
  const canCreateProjects = can("projects.create");

  // Check if there's a new query param indicating we should open the form
  useEffect(() => {
    const searchParams = new URLSearchParams(search);
    if (searchParams.has('new') && searchParams.get('new') === 'true') {
      setIsFormOpen(true);
      // Clear the query parameter
      setLocation('/projects', { replace: true });
    }
  }, [search, setLocation]);

  // Fetch projects
  const { data: projects, isLoading } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  // Derive from the list so the detail view reflects edits after refetch.
  const selectedProject = selectedProjectId !== null ? projects?.find((p) => p.id === selectedProjectId) ?? null : null;

  // Filter projects based on status and search term
  const filteredProjects = projects?.filter(project => {
    // Filter by status
    if (statusFilter !== "all" && project.status !== statusFilter) {
      return false;
    }
    
    // Filter by search term
    if (searchTerm && !project.name.toLowerCase().includes(searchTerm.toLowerCase()) && 
        !project.contractNumber.toLowerCase().includes(searchTerm.toLowerCase())) {
      return false;
    }
    
    return true;
  });

  // Calculate statistics
  const stats = projects ? {
    total: projects.length,
    active: projects.filter(p => p.status === 'active').length,
    completed: projects.filter(p => p.status === 'completed').length,
    inProgress: projects.filter(p => p.status === 'in progress').length,
    onHold: projects.filter(p => p.status === 'on hold').length,
  } : null;

  const handleOpenForm = () => {
    setEditingProject(null);
    setIsFormOpen(true);
  };

  const handleEditProject = (project: Project) => {
    setEditingProject(project);
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingProject(null);
  };

  const handleProjectClick = (project: Project) => {
    setSelectedProjectId(project.id);
  };

  const handleBackToProjects = () => {
    setSelectedProjectId(null);
  };

  const projectForm = isFormOpen && (
    <ProjectForm
      key={editingProject?.id ?? "new"}
      project={editingProject || undefined}
      isOpen={isFormOpen}
      onClose={handleCloseForm}
    />
  );

  if (selectedProject) {
    return (
      <>
        <ProjectDetailView
          project={selectedProject}
          onBack={handleBackToProjects}
          onEdit={canEditProjects ? handleEditProject : undefined}
        />
        {projectForm}
      </>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
            <Building2 className="h-8 w-8 text-blue-600" />
            Projects
          </h1>
          <p className="text-muted-foreground mt-1">Manage and monitor your construction projects</p>
        </div>
        {canCreateProjects && (
          <Button onClick={handleOpenForm} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5">
            <Plus className="mr-2 h-4 w-4" />
            New Project
          </Button>
        )}
      </div>

      {/* Statistics Cards */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="border-l-4 border-l-blue-500">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-blue-600 mb-1">
                <FolderOpen className="h-4 w-4" />
                <span className="text-sm font-medium">Total</span>
              </div>
              <div className="text-2xl font-bold text-foreground">{stats.total}</div>
            </CardContent>
          </Card>
          
          <Card className="border-l-4 border-l-green-500">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-green-600 mb-1">
                <CheckCircle className="h-4 w-4" />
                <span className="text-sm font-medium">Active</span>
              </div>
              <div className="text-2xl font-bold text-foreground">{stats.active}</div>
            </CardContent>
          </Card>
          
          <Card className="border-l-4 border-l-purple-500">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-purple-600 mb-1">
                <Clock className="h-4 w-4" />
                <span className="text-sm font-medium">In Progress</span>
              </div>
              <div className="text-2xl font-bold text-foreground">{stats.inProgress}</div>
            </CardContent>
          </Card>
          
          <Card className="border-l-4 border-l-gray-500">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground mb-1">
                <Building2 className="h-4 w-4" />
                <span className="text-sm font-medium">Completed</span>
              </div>
              <div className="text-2xl font-bold text-foreground">{stats.completed}</div>
            </CardContent>
          </Card>
        </div>
      )}
      
      {/* Filters */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-lg flex items-center gap-2">
            <Filter className="h-5 w-5" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="status-filter" className="text-sm font-medium text-foreground mb-2 block">
                Project Status
              </Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger id="status-filter" className="w-full">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="w-3 h-3 rounded-full p-0"></Badge>
                      All Statuses
                    </div>
                  </SelectItem>
                  <SelectItem value="active">
                    <div className="flex items-center gap-2">
                      <Badge className="w-3 h-3 rounded-full p-0 bg-green-100 text-green-800"></Badge>
                      Active
                    </div>
                  </SelectItem>
                  <SelectItem value="in progress">
                    <div className="flex items-center gap-2">
                      <Badge className="w-3 h-3 rounded-full p-0 bg-purple-100 text-purple-800"></Badge>
                      In Progress
                    </div>
                  </SelectItem>
                  <SelectItem value="completed">
                    <div className="flex items-center gap-2">
                      <Badge className="w-3 h-3 rounded-full p-0 bg-blue-100 text-blue-800"></Badge>
                      Completed
                    </div>
                  </SelectItem>
                  <SelectItem value="on hold">
                    <div className="flex items-center gap-2">
                      <Badge className="w-3 h-3 rounded-full p-0 bg-yellow-100 text-yellow-800"></Badge>
                      On Hold
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <Label htmlFor="search-projects" className="text-sm font-medium text-foreground mb-2 block">
                Search Projects
              </Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  id="search-projects" 
                  placeholder="Search by name or contract number..." 
                  className="pl-10"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
          </div>
          
          {(searchTerm || statusFilter !== "all") && (
            <div className="mt-4 flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                Showing {filteredProjects?.length || 0} of {projects?.length || 0} projects
              </span>
              {statusFilter !== "all" && (
                <Badge variant="secondary" className="text-xs">
                  Status: {statusFilter}
                </Badge>
              )}
              {searchTerm && (
                <Badge variant="secondary" className="text-xs">
                  Search: "{searchTerm}"
                </Badge>
              )}
            </div>
          )}
        </CardContent>
      </Card>
      
      {/* Projects Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Card key={n} className="overflow-hidden animate-pulse">
              <div className="h-4 bg-muted rounded w-3/4 m-4"></div>
              <div className="p-6 space-y-4">
                <div className="h-6 bg-muted rounded w-full"></div>
                <div className="h-4 bg-muted rounded w-1/2"></div>
                <div className="space-y-2">
                  <div className="h-4 bg-muted rounded w-full"></div>
                  <div className="h-4 bg-muted rounded w-2/3"></div>
                </div>
              </div>
              <div className="border-t p-4 bg-muted">
                <div className="flex justify-between">
                  <div className="h-4 bg-muted rounded w-16"></div>
                  <div className="h-4 bg-muted rounded w-20"></div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : filteredProjects && filteredProjects.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onEdit={canEditProjects ? handleEditProject : undefined}
              onClick={handleProjectClick}
            />
          ))}
        </div>
      ) : (
        <Card className="text-center py-12">
          <CardContent>
            <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
              <Building2 className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-semibold text-foreground mb-2">No Projects Found</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              {searchTerm || statusFilter !== "all"
                ? "Try adjusting your filters or search terms to find the projects you're looking for."
                : "Get started by creating your first project. Projects help you organize and track your construction work."}
            </p>
            {canCreateProjects && !(searchTerm || statusFilter !== "all") && (
              <Button onClick={handleOpenForm} className="bg-blue-600 hover:bg-blue-700 text-white">
                <Plus className="mr-2 h-4 w-4" />
                Create Your First Project
              </Button>
            )}
          </CardContent>
        </Card>
      )}
      
      {projectForm}
    </div>
  );
}
