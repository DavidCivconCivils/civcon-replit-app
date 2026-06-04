import { useQuery } from "@tanstack/react-query";
import { formatDate, getStatusColor } from "@/lib/utils";
import { Project } from "@shared/schema";
import {
  ResponsiveTable,
  ResponsiveTableHeader,
  ResponsiveTableBody,
  ResponsiveTableRow,
  ResponsiveTableCell,
  ResponsiveTableHeaderCell,
} from "@/components/ui/responsive-table";
import { LoadingTableRows } from "@/components/ui/loading-skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2 } from "lucide-react";

export function ProjectsTable() {
  const { data: projects, isLoading } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  return (
    <Card className="shadow-sm">
      <CardHeader className="p-6 pb-4">
        <CardTitle className="text-sm font-medium text-muted-foreground">Recent Projects</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-4">
            <LoadingTableRows rowCount={4} columnCount={4} />
          </div>
        ) : projects && projects.length > 0 ? (
          <ResponsiveTable minWidth={520}>
            <ResponsiveTableHeader>
              <ResponsiveTableRow>
                <ResponsiveTableHeaderCell essential>Project Name</ResponsiveTableHeaderCell>
                <ResponsiveTableHeaderCell essential>Contract #</ResponsiveTableHeaderCell>
                <ResponsiveTableHeaderCell hideOnMobile>Start Date</ResponsiveTableHeaderCell>
                <ResponsiveTableHeaderCell essential>Status</ResponsiveTableHeaderCell>
              </ResponsiveTableRow>
            </ResponsiveTableHeader>
            <ResponsiveTableBody>
              {projects.slice(0, 5).map((project) => {
                const { bg, text } = getStatusColor(project.status);
                return (
                  <ResponsiveTableRow key={project.id}>
                    <ResponsiveTableCell essential className="font-semibold text-sm text-foreground">
                      {project.name}
                    </ResponsiveTableCell>
                    <ResponsiveTableCell essential className="font-mono text-[13px] text-muted-foreground">
                      {project.contractNumber}
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnMobile className="text-[13px] text-muted-foreground">
                      {formatDate(project.startDate)}
                    </ResponsiveTableCell>
                    <ResponsiveTableCell essential>
                      <span className={`px-2.5 py-1 inline-flex text-xs font-medium rounded-full ${bg} ${text}`}>
                        {project.status.charAt(0).toUpperCase() + project.status.slice(1)}
                      </span>
                    </ResponsiveTableCell>
                  </ResponsiveTableRow>
                );
              })}
            </ResponsiveTableBody>
          </ResponsiveTable>
        ) : (
          <EmptyState icon={Building2} title="No projects found" />
        )}
      </CardContent>
    </Card>
  );
}
