import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import { BarChart2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface TopProject {
  projectId: number;
  projectName: string;
  totalSpend: number;
}

export function OrderPerformanceStats() {
  const { data: projects = [], isLoading } = useQuery<TopProject[]>({
    queryKey: ['/api/dashboard/top-projects'],
    staleTime: 5 * 60 * 1000,
  });

  const maxSpend = projects.length > 0 ? projects[0].totalSpend : 1;

  return (
    <Card
      className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
      style={{ borderRadius: '12px' }}
    >
      <CardHeader className="p-6 pb-4">
        <div className="flex items-center gap-2">
          <BarChart2 className="w-5 h-5 text-muted-foreground" />
          <CardTitle className="text-sm font-medium text-muted-foreground">Top Projects by Spend (This Month)</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="p-6 pt-0">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-1 animate-pulse">
                <div className="h-3 bg-muted rounded w-3/4" />
                <div className="h-2 bg-muted rounded w-full" />
              </div>
            ))}
          </div>
        ) : projects.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No project spend this month</p>
        ) : (
          <div className="space-y-4">
            {projects.map((project) => {
              const barWidth = Math.round((project.totalSpend / maxSpend) * 100);
              return (
                <div key={project.projectId} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-foreground truncate max-w-[65%]">
                      {project.projectName}
                    </span>
                    <span className="text-sm font-semibold text-foreground ml-2 flex-shrink-0">
                      {formatCurrency(project.totalSpend)}
                    </span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2">
                    <div
                      className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
