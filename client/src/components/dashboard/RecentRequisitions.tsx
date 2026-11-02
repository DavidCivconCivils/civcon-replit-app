import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Requisition } from "@shared/schema";
import { formatDate } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import { StatusBadge } from "@/components/ui/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, CalendarDays, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function RecentRequisitions() {
  // Fetch first page of requisitions (most recent) with unique query key
  const { data: requisitionsData, isLoading } = useQuery<{
    requisitions: Requisition[];
    totalCount: number;
    statusCounts: any;
  }>({
    queryKey: ['/api/requisitions', 'recent', { page: 1, pageSize: 5 }],
    queryFn: async () => {
      const response = await apiRequest('GET', '/api/requisitions?page=1&pageSize=5');
      return await response.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  const requisitions = requisitionsData?.requisitions || [];

  if (isLoading) {
    return (
      <Card 
        className="lg:col-span-2 bg-card border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
        style={{ borderRadius: '12px' }}
      >
        <CardHeader className="p-6 pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium text-muted-foreground">Recent Requisitions</CardTitle>
            <Link href="/requisitions" className="text-sm text-primary hover:text-primary/80">
              View All
            </Link>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-border">
            {Array(4).fill(0).map((_, i) => (
              <div key={i} className="px-6 py-4 flex items-center justify-between">
                <div className="flex-1">
                  <Skeleton className="h-4 w-32 mb-2" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card 
      className="lg:col-span-2 bg-card border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
      style={{ borderRadius: '12px' }}
    >
      <CardHeader className="p-6 pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-muted-foreground">Recent Requisitions</CardTitle>
          <Link href="/requisitions" className="text-sm font-medium text-primary hover:text-primary/80 transition-colors" data-testid="link-view-all-requisitions">
            View All →
          </Link>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-border">
          {requisitions && requisitions.length > 0 ? (
            requisitions.slice(0, 5).map((req) => {
              return (
                <Link
                  key={req.id}
                  href="/requisitions"
                  className="px-6 py-4 flex items-center justify-between hover:bg-muted transition-colors cursor-pointer group"
                >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-10 h-10 rounded-lg surface-soft-info flex items-center justify-center flex-shrink-0">
                        <FileText className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                          {req.requisitionNumber}
                        </p>
                        <p className="text-[13px] text-muted-foreground flex items-center gap-1">
                          <CalendarDays className="w-3 h-3" />
                          {formatDate(req.requestDate)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <StatusBadge status={req.status} variant="compact" />
                      <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                </Link>
              );
            })
          ) : (
            <div className="px-6 py-12 text-center">
              <FileText className="w-12 h-12 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No requisitions found</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
