
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Project } from "@shared/schema";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Calendar,
  DollarSign,
  MapPin,
  Building2,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Clock
} from "lucide-react";

function getStatusColor(status: string) {
  switch (status.toLowerCase()) {
    case 'active':
      return { bg: 'construction-status-active', text: 'text-white', icon: CheckCircle2 };
    case 'completed':
      return { bg: 'construction-status-completed', text: 'text-white', icon: CheckCircle2 };
    case 'on-hold':
      return { bg: 'construction-status-pending', text: 'text-white', icon: Clock };
    default:
      return { bg: 'bg-gray-500', text: 'text-white', icon: AlertCircle };
  }
}

export default function ProjectsTable() {
  const { data: projects, isLoading } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  if (isLoading) {
    return (
      <div className="construction-card rivet-pattern">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wide">
              Active Projects
            </h3>
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-orange-500"></div>
          </div>
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-16 bg-gray-200 rounded animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="construction-card rivet-pattern">
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wide flex items-center gap-2">
            <Building2 className="h-5 w-5 text-orange-500" />
            Active Projects
          </h3>
          <Link href="/projects">
            <Button variant="outline" size="sm" className="construction-button text-xs">
              View All
            </Button>
          </Link>
        </div>
        
        <div className="construction-table rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-gray-300">
                <TableHead className="font-bold text-white">Project</TableHead>
                <TableHead className="font-bold text-white">Contract</TableHead>
                <TableHead className="font-bold text-white">Status</TableHead>
                <TableHead className="font-bold text-white">Start Date</TableHead>
                <TableHead className="font-bold text-white">Progress</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects && projects.length > 0 ? (
                projects.slice(0, 5).map((project) => {
                  const { bg, text, icon: StatusIcon } = getStatusColor(project.status);
                  const startDate = new Date(project.startDate).toLocaleDateString();
                  
                  return (
                    <TableRow key={project.id} className="hover:bg-orange-50 transition-colors">
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-orange-500 rounded-full" />
                          <span className="font-semibold">{project.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {project.contractNumber}
                      </TableCell>
                      <TableCell>
                        <div className={`${bg} inline-flex items-center gap-1`}>
                          <StatusIcon className="h-3 w-3" />
                          {project.status}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {startDate}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="construction-progress-bar w-16">
                            <div 
                              className="construction-progress-fill" 
                              style={{ width: `${Math.random() * 100}%` }}
                            />
                          </div>
                          <span className="text-xs text-gray-500 font-mono">
                            {Math.floor(Math.random() * 100)}%
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8">
                    <div className="flex flex-col items-center gap-2 text-gray-500">
                      <Building2 className="h-8 w-8" />
                      <p>No projects found</p>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        
        {/* Summary Stats */}
        {projects && projects.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-4 text-center">
            <div className="bg-green-50 rounded-lg p-3">
              <div className="text-lg font-bold text-green-700">
                {projects.filter(p => p.status === 'active').length}
              </div>
              <div className="text-xs text-green-600 uppercase tracking-wide">Active</div>
            </div>
            <div className="bg-blue-50 rounded-lg p-3">
              <div className="text-lg font-bold text-blue-700">
                {projects.filter(p => p.status === 'completed').length}
              </div>
              <div className="text-xs text-blue-600 uppercase tracking-wide">Completed</div>
            </div>
            <div className="bg-orange-50 rounded-lg p-3">
              <div className="text-lg font-bold text-orange-700">
                {projects.filter(p => p.status === 'on-hold').length}
              </div>
              <div className="text-xs text-orange-600 uppercase tracking-wide">On Hold</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
