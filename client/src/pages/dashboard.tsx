import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { RecentRequisitions } from "@/components/dashboard/RecentRequisitions";
import { ProjectsTable } from "@/components/dashboard/ProjectsTable";
import { OrderPerformanceStats } from "@/components/dashboard/OrderPerformanceStats";
import ChangeLogSection from "@/components/dashboard/ChangeLogSection";
import { OutstandingAcrossCompanies } from "@/components/outstanding/OutstandingAcrossCompanies";
import { FloatingActionButton } from "@/components/ui/floating-action-button";
import { PageHeader } from "@/components/ui/page-header";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { 
  TrendingUp, 
  FileText,
  PoundSterling,
  Plus,
  RefreshCw,
  Clock,
  AlertTriangle,
  GraduationCap,
  Package,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { format } from "date-fns";
import { formatCurrency } from "@/lib/utils";

interface AgingRequisition {
  id: number;
  requisitionNumber: string;
  projectName: string;
  supplierName: string;
  totalAmount: string;
  createdAt: string;
  daysAging: number;
}

interface ExpiringCertification {
  id: number;
  employeeName: string;
  certificationName: string;
  expiryDate: string;
  daysUntilExpiry: number;
  status: 'expired' | 'critical' | 'warning' | 'upcoming';
}

interface RequisitionAwaitingPO {
  id: number;
  requisitionNumber: string;
  supplierName: string;
  projectName: string;
  totalAmount: string;
  approvedDate: string;
  daysSinceApproval: number;
}

interface DashboardStats {
  totalUsers: number;
  totalProjects: number;
  totalSuppliers: number;
  totalRequisitions: number;
  pendingRequisitions: number;
  approvedRequisitions: number;
  totalPurchaseOrders: number;
  monthlySpend: number;
  agingRequisitions: AgingRequisition[];
  expiringCertifications: ExpiringCertification[];
  expiringCertificationsTotal?: number;
  requisitionsAwaitingPO: RequisitionAwaitingPO[];
  worksTypeBreakdown?: {
    normalWorksCount: number;
    ceCount: number;
    naCount: number;
    normalWorksAmount: number;
    ceAmount: number;
  };
}

export default function Dashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showChangeLogs, setShowChangeLogs] = useState(false);

  const { data: stats, isLoading: statsLoading, isError: statsError, dataUpdatedAt } = useQuery<DashboardStats>({
    queryKey: ['/api/dashboard/stats'],
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  if (statsLoading) {
    return <div className="p-6">Loading dashboard...</div>;
  }

  if (statsError || !stats) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-destructive/25 bg-destructive/10 p-4 text-destructive">
          Failed to load dashboard data. Please refresh the page or try again later.
        </div>
      </div>
    );
  }

  // Ensure requisitionsAwaitingPO is always an array (for backwards compatibility with cached data)
  const requisitionsAwaitingPO = stats.requisitionsAwaitingPO || [];

  const handleNavigation = (path: string) => {
    setLocation(path);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats'] });
    await queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
    await queryClient.invalidateQueries({ queryKey: ['/api/projects'] });
    await queryClient.invalidateQueries({ queryKey: ['/api/change-logs'] });
    setIsRefreshing(false);
  };

  const getUrgencyBadge = (daysAging: number) => {
    if (daysAging >= 7) return <Badge variant="destructive" className="text-xs">Critical</Badge>;
    if (daysAging >= 5) return <Badge variant="outline" className="text-xs badge-soft-warning">Urgent</Badge>;
    return <Badge variant="outline" className="text-xs badge-soft-warning">Aging</Badge>;
  };

  const getExpiryBadge = (status: string, days: number) => {
    if (status === 'expired') return <Badge variant="destructive" className="text-xs">{Math.abs(days)}d overdue</Badge>;
    if (status === 'critical') return <Badge variant="destructive" className="text-xs">{days}d left</Badge>;
    if (status === 'warning') return <Badge variant="outline" className="text-xs badge-soft-warning">{days}d left</Badge>;
    return <Badge variant="outline" className="text-xs badge-soft-info">{days}d left</Badge>;
  };

  return (
    <div className="space-y-5 container-responsive">
      {/* Dashboard header */}
      <PageHeader
        title="Dashboard"
        actions={
          <>
            <span className="text-xs text-muted-foreground">
              Last updated: {format(dataUpdatedAt || Date.now(), 'h:mm a')}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="text-muted-foreground hover:text-foreground"
              data-testid="button-refresh-dashboard"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </>
        }
      />

      <OutstandingAcrossCompanies />

      {/* Key Metrics - Only actionable stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatsCard
          title="Monthly Spend"
          value={formatCurrency(stats.monthlySpend)}
          icon={PoundSterling}
          description="Current month expenditure"
        />
        <StatsCard
          title="Pending Approval"
          value={stats.pendingRequisitions.toString()}
          icon={Clock}
          description="Requisitions awaiting approval"
          trend={stats.pendingRequisitions > 5 ? "warning" : undefined}
        />
        <StatsCard
          title="Purchase Orders"
          value={stats.totalPurchaseOrders.toString()}
          icon={TrendingUp}
          description="Total orders created"
        />
        <StatsCard
          title="Total Requisitions"
          value={stats.totalRequisitions.toString()}
          icon={FileText}
          description="All time requisitions"
        />
      </div>

      {/* Works Type Breakdown */}
      {stats.worksTypeBreakdown && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <Card className="shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Normal Works</p>
                  <p className="text-2xl font-bold text-foreground">{stats.worksTypeBreakdown.normalWorksCount}</p>
                  <p className="text-xs text-muted-foreground mt-1">{formatCurrency(stats.worksTypeBreakdown.normalWorksAmount)} total</p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-sm font-medium badge-soft-neutral">
                  Normal Works
                </span>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Compensation Events (CE)</p>
                  <p className="text-2xl font-bold text-warning">{stats.worksTypeBreakdown.ceCount}</p>
                  <p className="text-xs text-muted-foreground mt-1">{formatCurrency(stats.worksTypeBreakdown.ceAmount)} total</p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-sm font-medium badge-soft-warning">
                  CE
                </span>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Unclassified (N/A)</p>
                  <p className="text-2xl font-bold text-foreground">{stats.worksTypeBreakdown.naCount}</p>
                  <p className="text-xs text-muted-foreground mt-1">Legacy records</p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-sm font-medium badge-soft-neutral">
                  N/A
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Actionable Alerts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Aging Requisitions */}
        <Card className="shadow-sm">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full surface-soft-warning flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <CardTitle className="text-sm font-medium text-foreground">Aging Requisitions</CardTitle>
              </div>
              {stats.agingRequisitions.length > 0 && (
                <Badge variant="outline" className="badge-soft-warning">
                  {stats.agingRequisitions.length}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            {stats.agingRequisitions.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No aging requisitions</p>
            ) : (
              <div className="space-y-2">
                {stats.agingRequisitions.map((req) => (
                  <button
                    type="button"
                    key={req.id} 
                    className="w-full text-left flex items-center justify-between p-2 rounded-lg bg-muted hover:bg-muted/70 cursor-pointer"
                    onClick={() => handleNavigation('/requisitions?status=pending')}
                    data-testid={`aging-req-${req.id}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">{req.requisitionNumber}</p>
                      <p className="text-xs text-muted-foreground truncate">{req.supplierName}</p>
                    </div>
                    <div className="flex items-center gap-2 ml-2">
                      {getUrgencyBadge(req.daysAging)}
                    </div>
                  </button>
                ))}
                {stats.agingRequisitions.length > 0 && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full text-muted-foreground hover:text-foreground hover:bg-muted"
                    onClick={() => handleNavigation('/requisitions?status=pending')}
                  >
                    View all pending
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Training Expirations */}
        <Card className="shadow-sm">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full surface-soft-danger flex items-center justify-center">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <CardTitle className="text-sm font-medium text-foreground">Training Expirations</CardTitle>
              </div>
              {stats.expiringCertifications.length > 0 && (
                <Badge variant="outline" className="badge-soft-danger">
                  {stats.expiringCertificationsTotal ?? stats.expiringCertifications.length}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            {stats.expiringCertifications.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No expired or expiring certifications</p>
            ) : (
              <div className="space-y-2">
                {stats.expiringCertifications.map((cert) => (
                  <button
                    type="button"
                    key={cert.id} 
                    className="w-full text-left flex items-center justify-between p-2 rounded-lg bg-muted hover:bg-muted/70 cursor-pointer"
                    onClick={() => handleNavigation('/training-matrix')}
                    data-testid={`expiring-cert-${cert.id}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">{cert.employeeName}</p>
                      <p className="text-xs text-muted-foreground truncate">{cert.certificationName}</p>
                    </div>
                    <div className="flex items-center gap-2 ml-2">
                      {getExpiryBadge(cert.status, cert.daysUntilExpiry)}
                    </div>
                  </button>
                ))}
                {stats.expiringCertifications.length > 0 && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full text-muted-foreground hover:text-foreground hover:bg-muted"
                    onClick={() => handleNavigation('/training-matrix')}
                  >
                    {(stats.expiringCertificationsTotal ?? 0) > stats.expiringCertifications.length
                      ? `View all ${stats.expiringCertificationsTotal} in the training matrix`
                      : "View training matrix"}
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Requisitions Awaiting Purchase Order */}
        <Card className="shadow-sm">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full surface-soft-info flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
                <CardTitle className="text-sm font-medium text-foreground">Requisitions Awaiting PO</CardTitle>
              </div>
              {requisitionsAwaitingPO.length > 0 && (
                <Badge variant="outline" className="badge-soft-info">
                  {requisitionsAwaitingPO.length}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            {requisitionsAwaitingPO.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No requisitions awaiting PO</p>
            ) : (
              <div className="space-y-2">
                {requisitionsAwaitingPO.map((req) => (
                  <button
                    type="button"
                    key={req.id} 
                    className="w-full text-left flex items-center justify-between p-2 rounded-lg bg-muted hover:bg-muted/70 cursor-pointer"
                    onClick={() => handleNavigation('/orders')}
                    data-testid={`req-awaiting-po-${req.id}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">{req.requisitionNumber}</p>
                      <p className="text-xs text-muted-foreground truncate">{req.supplierName}</p>
                    </div>
                    <div className="flex items-center gap-2 ml-2">
                      <Badge variant="outline" className="text-xs badge-soft-info">
                        {req.daysSinceApproval}d ago
                      </Badge>
                    </div>
                  </button>
                ))}
                {requisitionsAwaitingPO.length > 0 && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full text-muted-foreground hover:text-foreground hover:bg-muted"
                    onClick={() => handleNavigation('/orders')}
                  >
                    View orders page
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Performance Stats */}
      <OrderPerformanceStats />

      {/* Recent activity + projects side-by-side on wide screens to reduce scroll */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <RecentRequisitions />
        <ProjectsTable />
      </div>

      {/* System Updates - Collapsible */}
      <div className="space-y-2">
        <Button
          variant="ghost"
          onClick={() => setShowChangeLogs(!showChangeLogs)}
          aria-expanded={showChangeLogs}
          className="w-full flex items-center justify-between p-4 bg-card border border-border rounded-xl shadow-sm hover:bg-muted h-auto"
        >
          <span className="text-sm font-medium text-muted-foreground">System Updates</span>
          {showChangeLogs ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
        {showChangeLogs && <ChangeLogSection />}
      </div>

      {/* Floating Action Button */}
      <FloatingActionButton 
        icon={Plus}
        label="Create New Requisition"
        onClick={() => handleNavigation('/requisitions?new=true')}
        size="lg"
        pulsing={true}
        variant="primary"
      />
    </div>
  );
}
