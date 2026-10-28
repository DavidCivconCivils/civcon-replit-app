
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Project } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { formatDate, getStatusColor } from "@/lib/utils";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Eye, Edit, FileText, Calendar, MapPin, Building2, Hash } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface ProjectCardProps {
  project: Project;
  onEdit?: (project: Project) => void;
  onClick?: (project: Project) => void;
}

export default function ProjectCard({ project, onEdit, onClick }: ProjectCardProps) {
  const { bg, text } = getStatusColor(project.status);

  // Server-side count of pending requisitions for this project (not just page 1)
  const { data: outstandingCount = 0 } = useQuery<number>({
    queryKey: ['/api/requisitions', 'project-pending-count', project.id],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/requisitions?projectId=${project.id}&status=pending&pageSize=1`);
      const data = await res.json();
      return data?.totalCount ?? 0;
    },
    staleTime: 2 * 60 * 1000,
  });

  return (
    <Card 
      className="group overflow-hidden flex flex-col cursor-pointer border-l-4 border-l-blue-500 bg-gradient-to-br from-card to-muted/30 card-hover"
      hover={true}
      interactive={true}
    >
      <CardHeader 
        className="pb-3 space-y-3"
        onClick={() => onClick?.(project)}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2 text-blue-600">
            <Building2 className="h-5 w-5" />
            <span className="text-xs font-medium uppercase tracking-wide">Project</span>
          </div>
          <Badge className={`${bg} ${text} font-medium`}>
            {project.status.charAt(0).toUpperCase() + project.status.slice(1)}
          </Badge>
        </div>
        
        <div>
          <h3 className="text-xl font-bold text-foreground group-hover:text-blue-600 transition-colors">
            {project.name}
          </h3>
          <div className="flex items-center gap-1 mt-1 text-sm text-muted-foreground">
            <Hash className="h-3 w-3" />
            <span className="font-mono">{project.contractNumber}</span>
          </div>
        </div>
      </CardHeader>

      <CardContent 
        className="flex-grow space-y-4 px-6 pb-4"
        onClick={() => onClick?.(project)}
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm text-foreground">
            <Calendar className="h-4 w-4 text-blue-500" />
            <span className="font-medium">Started:</span>
            <span>{formatDate(project.startDate)}</span>
          </div>
          
          {project.address && (
            <div className="flex items-start gap-2 text-sm text-foreground">
              <MapPin className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
              <div>
                <span className="font-medium">Location:</span>
                <p className="text-muted-foreground mt-0.5 leading-relaxed">{project.address}</p>
              </div>
            </div>
          )}

          {project.what3words && (
            <div className="bg-blue-50 dark:bg-blue-950/40 px-3 py-2 rounded-lg">
              <div className="text-xs font-medium text-blue-700 dark:text-blue-300 mb-1">What3Words</div>
              <div className="font-mono text-sm text-blue-800 dark:text-blue-200">{project.what3words}</div>
            </div>
          )}
        </div>
      </CardContent>

      <CardFooter className="border-t bg-muted/50 p-4 flex items-center justify-between">
        {onEdit ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(project);
            }}
            className="text-blue-600 text-sm hover:text-blue-700 hover:underline flex items-center gap-1 font-medium transition-colors"
            aria-label={`Edit ${project.name}`}
          >
            <Edit size={14} />
            Edit
          </button>
        ) : <span />}
        
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClick?.(project);
            }}
            aria-label={`View details for ${project.name}`}
            className="text-muted-foreground text-sm hover:text-foreground hover:underline flex items-center gap-1 font-medium transition-colors"
          >
            <Eye size={14} />
            View Details
          </button>
          
          <Link
            href={`/requisitions?projectId=${project.id}&status=pending`}
            onClick={(e) => e.stopPropagation()}
            className="text-blue-600 text-sm hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-medium transition-colors"
            aria-label={`Requisitions for ${project.name}${outstandingCount > 0 ? `, ${outstandingCount} pending` : ''}`}
          >
              <FileText size={14} />
              Requisitions
              {outstandingCount > 0 && (
                <Badge variant="destructive" className="ml-1 px-1.5 py-0.5 text-xs h-5">
                  {outstandingCount}
                </Badge>
              )}
          </Link>
        </div>
      </CardFooter>
    </Card>
  );
}
