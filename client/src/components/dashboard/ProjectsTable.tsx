import { useQuery } from "@tanstack/react-query";
import { formatCurrency, formatDate, getStatusColor } from "@/lib/utils";
import { Project } from "@shared/schema";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProjectsTable() {
  const { data: projects, isLoading } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-3 py-4 sm:px-4 sm:py-5 md:px-6 border-b border-neutral-secondary">
          <h3 className="text-base sm:text-lg font-medium text-neutral-text">Recent Projects</h3>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs sm:text-sm">Project Name</TableHead>
                <TableHead className="text-xs sm:text-sm">Contract #</TableHead>
                <TableHead className="text-xs sm:text-sm hidden sm:table-cell">Start Date</TableHead>
                <TableHead className="text-xs sm:text-sm">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array(4).fill(0).map((_, i) => (
                <TableRow key={i}>
                  <TableCell className="min-w-[120px]"><Skeleton className="h-4 w-24 sm:w-32" /></TableCell>
                  <TableCell className="min-w-[100px]"><Skeleton className="h-4 w-16 sm:w-24" /></TableCell>
                  <TableCell className="hidden sm:table-cell min-w-[100px]"><Skeleton className="h-4 w-20" /></TableCell>
                  <TableCell className="min-w-[80px]"><Skeleton className="h-6 w-12 sm:w-16 rounded-full" /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow overflow-hidden">
      <div className="px-3 py-4 sm:px-4 sm:py-5 md:px-6 border-b border-neutral-secondary">
        <h3 className="text-base sm:text-lg font-medium text-neutral-text">Recent Projects</h3>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs sm:text-sm min-w-[120px]">Project Name</TableHead>
              <TableHead className="text-xs sm:text-sm min-w-[100px]">Contract #</TableHead>
              <TableHead className="text-xs sm:text-sm hidden sm:table-cell min-w-[100px]">Start Date</TableHead>
              <TableHead className="text-xs sm:text-sm min-w-[80px]">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects && projects.length > 0 ? (
              projects.slice(0, 4).map((project) => {
                const { bg, text } = getStatusColor(project.status);
                return (
                  <TableRow key={project.id}>
                    <TableCell className="font-medium text-xs sm:text-sm truncate max-w-32 sm:max-w-none min-w-[120px]">{project.name}</TableCell>
                    <TableCell className="font-mono text-neutral-textLight text-xs sm:text-sm min-w-[100px]">{project.contractNumber}</TableCell>
                    <TableCell className="text-neutral-textLight text-xs sm:text-sm hidden sm:table-cell min-w-[100px]">{formatDate(project.startDate)}</TableCell>
                    <TableCell className="min-w-[80px]">
                      <span className={`px-1.5 sm:px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${bg} ${text}`}>
                        {project.status.charAt(0).toUpperCase() + project.status.slice(1)}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-4 text-neutral-textLight">
                  No projects found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
