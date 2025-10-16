import { useQuery } from "@tanstack/react-query";
import { formatCurrency, formatDate, getStatusColor } from "@/lib/utils";
import { Project } from "@shared/schema";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2 } from "lucide-react";

export function ProjectsTable() {
  const { data: projects, isLoading } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  if (isLoading) {
    return (
      <Card 
        className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
        style={{ borderRadius: '12px' }}
      >
        <CardHeader className="p-6 pb-4">
          <CardTitle className="text-sm font-medium text-gray-500">Recent Projects</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs font-medium text-gray-500">Project Name</TableHead>
                  <TableHead className="text-xs font-medium text-gray-500">Contract #</TableHead>
                  <TableHead className="text-xs font-medium text-gray-500 hidden sm:table-cell">Start Date</TableHead>
                  <TableHead className="text-xs font-medium text-gray-500">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array(4).fill(0).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-16 rounded-full" /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card 
      className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
      style={{ borderRadius: '12px' }}
    >
      <CardHeader className="p-6 pb-4">
        <CardTitle className="text-sm font-medium text-gray-500">Recent Projects</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-gray-100">
                <TableHead className="text-xs font-medium text-gray-500">Project Name</TableHead>
                <TableHead className="text-xs font-medium text-gray-500">Contract #</TableHead>
                <TableHead className="text-xs font-medium text-gray-500 hidden sm:table-cell">Start Date</TableHead>
                <TableHead className="text-xs font-medium text-gray-500">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects && projects.length > 0 ? (
                projects.slice(0, 5).map((project) => {
                  const { bg, text } = getStatusColor(project.status);
                  return (
                    <TableRow key={project.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                      <TableCell className="font-semibold text-sm text-gray-900">{project.name}</TableCell>
                      <TableCell className="font-mono text-[13px] text-gray-500">{project.contractNumber}</TableCell>
                      <TableCell className="text-[13px] text-gray-400 hidden sm:table-cell">{formatDate(project.startDate)}</TableCell>
                      <TableCell>
                        <span className={`px-2.5 py-1 inline-flex text-xs font-medium rounded-full ${bg} ${text}`}>
                          {project.status.charAt(0).toUpperCase() + project.status.slice(1)}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-12">
                    <Building2 className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                    <p className="text-sm text-gray-400">No projects found</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
