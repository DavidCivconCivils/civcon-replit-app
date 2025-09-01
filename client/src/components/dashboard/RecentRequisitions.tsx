import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Requisition } from "@shared/schema";
import { formatDate, getStatusColor } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, CalendarDays } from "lucide-react";
import { AnimatedCard, AnimatedCardHeader, AnimatedCardContent } from "@/components/ui/animated-card";

export function RecentRequisitions() {
  const { data: requisitions, isLoading } = useQuery<Requisition[]>({
    queryKey: ['/api/requisitions'],
  });

  if (isLoading) {
    return (
      <AnimatedCard className="lg:col-span-2" loading={true}>
        <AnimatedCardHeader className="border-b border-neutral-secondary flex flex-row justify-between items-center space-y-0">
          <h3 className="text-lg font-medium text-neutral-text">Recent Requisitions</h3>
          <Link href="/requisitions" className="text-primary text-sm hover:underline button-press interactive-scale">
            View All
          </Link>
        </AnimatedCardHeader>
        <AnimatedCardContent className="p-0">
          <ul className="divide-y divide-neutral-secondary">
            {Array(4).fill(0).map((_, i) => (
              <li key={i} className="px-4 py-3 flex items-center justify-between animate-slide-up" style={{ animationDelay: `${i * 100}ms` }}>
                <div>
                  <Skeleton className="h-4 w-48 mb-2" />
                  <Skeleton className="h-3 w-32" />
                </div>
                <div className="flex items-center">
                  <Skeleton className="h-6 w-24 rounded-full mr-2" />
                  <ChevronRight className="text-neutral-textLight" size={18} />
                </div>
              </li>
            ))}
          </ul>
        </AnimatedCardContent>
      </AnimatedCard>
    );
  }

  return (
    <AnimatedCard className="lg:col-span-2" variant="elevated" hover={true}>
      <AnimatedCardHeader className="border-b border-neutral-secondary flex flex-row justify-between items-center space-y-0">
        <h3 className="text-lg font-medium text-neutral-text">Recent Requisitions</h3>
        <Link href="/requisitions" className="text-primary text-sm hover:underline button-press interactive-scale gentle-bounce">
          View All
        </Link>
      </AnimatedCardHeader>
      <AnimatedCardContent className="p-0">
        <ul className="divide-y divide-neutral-secondary">
          {requisitions && requisitions.length > 0 ? (
            requisitions.slice(0, 4).map((req, index) => {
              const { bg, text } = getStatusColor(req.status);
              return (
                <li 
                  key={req.id} 
                  className="px-4 py-3 flex items-center justify-between hover:bg-neutral-secondary/20 transition-all duration-200 cursor-pointer hover:translate-x-1 animate-slide-up group"
                  style={{ animationDelay: `${index * 100}ms` }}
                >
                  <div>
                    <p className="text-sm font-medium group-hover:text-blue-600 transition-colors">{req.requisitionNumber}</p>
                    <p className="text-xs text-neutral-textLight flex items-center">
                      <CalendarDays className="mr-1 interactive-scale" size={12} />
                      {formatDate(req.requestDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={req.status} variant="compact" />
                    <Link href={`/requisitions`}>
                      <ChevronRight className="text-neutral-textLight hover:text-blue-600 transition-colors interactive-scale" size={18} />
                    </Link>
                  </div>
                </li>
              );
            })
          ) : (
            <li className="px-4 py-6 text-center text-neutral-textLight animate-fade-in">
              No requisitions found.
            </li>
          )}
        </ul>
      </AnimatedCardContent>
    </AnimatedCard>
  );
}
