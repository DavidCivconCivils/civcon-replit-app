import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { RecentRequisitions } from "@/components/dashboard/RecentRequisitions";
import { ProjectsTable } from "@/components/dashboard/ProjectsTable";
import { OrderPerformanceStats } from "@/components/dashboard/OrderPerformanceStats";
import ChangeLogSection from "@/components/dashboard/ChangeLogSection";
import { FloatingActionButton } from "@/components/ui/floating-action-button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { 
  ShoppingCart, 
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
  Eye
} from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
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
  status: 'critical' | 'warning' | 'upcoming';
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
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showChangeLogs, setShowChangeLogs] = useState(false);

  const { data: stats, isLoading: statsLoading, isError: statsError } = useQuery<DashboardStats>({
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
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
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
    setLastUpdated(new Date());
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const getUrgencyBadge = (daysAging: number) => {
    if (daysAging >= 7) return <Badge variant="destructive" className="text-xs">Critical</Badge>;
    if (daysAging >= 5) return <Badge variant="outline" className="text-xs bg-orange-50 text-orange-700 border-orange-200">Urgent</Badge>;
    return <Badge variant="outline" className="text-xs bg-yellow-50 text-yellow-700 border-yellow-200">Aging</Badge>;
  };

  const getExpiryBadge = (status: string, days: number) => {
    if (status === 'critical') return <Badge variant="destructive" className="text-xs">{days}d left</Badge>;
    if (status === 'warning') return <Badge variant="outline" className="text-xs bg-orange-50 text-orange-700 border-orange-200">{days}d left</Badge>;
    return <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">{days}d left</Badge>;
  };

  return (
    <div className="space-y-5 container-responsive">
      {/* Dashboard title with refresh button */}
      <div className="flex items-center justify-between">
        <h1 className="font-bold" style={{ color: '#1A1A1A', fontSize: 'clamp(1.5rem, calc(4vw + 0.5rem), 2rem)' }}>Dashboard</h1>
        
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-400">
            Last updated: {format(lastUpdated, 'h:mm a')}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="text-gray-600 hover:text-gray-900"
            data-testid="button-refresh-dashboard"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Key Metrics - Only actionable stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatsCard
          title="Monthly Spend"
          value={`£${stats.monthlySpend.toLocaleString()}`}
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
          <Card className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]" style={{ borderRadius: '12px' }}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Normal Works</p>
                  <p className="text-2xl font-bold text-slate-800">{stats.worksTypeBreakdown.normalWorksCount}</p>
                  <p className="text-xs text-gray-400 mt-1">£{stats.worksTypeBreakdown.normalWorksAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} total</p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-sm font-medium bg-slate-100 text-slate-700 border border-slate-200">
                  Normal Works
                </span>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]" style={{ borderRadius: '12px' }}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Compensation Events (CE)</p>
                  <p className="text-2xl font-bold text-orange-700">{stats.worksTypeBreakdown.ceCount}</p>
                  <p className="text-xs text-gray-400 mt-1">£{stats.worksTypeBreakdown.ceAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} total</p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-sm font-medium bg-orange-100 text-orange-700 border border-orange-200">
                  CE
                </span>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]" style={{ borderRadius: '12px' }}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Unclassified (N/A)</p>
                  <p className="text-2xl font-bold text-gray-600">{stats.worksTypeBreakdown.naCount}</p>
                  <p className="text-xs text-gray-400 mt-1">Legacy records</p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-sm font-medium bg-gray-50 text-gray-500 border border-gray-200">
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
        <Card className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]" style={{ borderRadius: '12px' }}>
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-orange-50 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4 text-orange-600" />
                </div>
                <CardTitle className="text-sm font-medium text-gray-700">Aging Requisitions</CardTitle>
              </div>
              {stats.agingRequisitions.length > 0 && (
                <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200">
                  {stats.agingRequisitions.length}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            {stats.agingRequisitions.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">No aging requisitions</p>
            ) : (
              <div className="space-y-2">
                {stats.agingRequisitions.map((req) => (
                  <div 
                    key={req.id} 
                    className="flex items-center justify-between p-2 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer"
                    onClick={() => handleNavigation('/requisitions')}
                    data-testid={`aging-req-${req.id}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 truncate">{req.requisitionNumber}</p>
                      <p className="text-xs text-gray-500 truncate">{req.supplierName}</p>
                    </div>
                    <div className="flex items-center gap-2 ml-2">
                      {getUrgencyBadge(req.daysAging)}
                    </div>
                  </div>
                ))}
                {stats.agingRequisitions.length > 0 && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full text-orange-600 hover:text-orange-700 hover:bg-orange-50"
                    onClick={() => handleNavigation('/requisitions')}
                  >
                    View all pending
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Training Expirations */}
        <Card className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]" style={{ borderRadius: '12px' }}>
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-red-50 flex items-center justify-center">
                  <GraduationCap className="w-4 h-4 text-red-600" />
                </div>
                <CardTitle className="text-sm font-medium text-gray-700">Training Expirations</CardTitle>
              </div>
              {stats.expiringCertifications.length > 0 && (
                <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
                  {stats.expiringCertifications.length}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            {stats.expiringCertifications.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">No expiring certifications</p>
            ) : (
              <div className="space-y-2">
                {stats.expiringCertifications.map((cert) => (
                  <div 
                    key={cert.id} 
                    className="flex items-center justify-between p-2 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer"
                    onClick={() => handleNavigation('/training-matrix')}
                    data-testid={`expiring-cert-${cert.id}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 truncate">{cert.employeeName}</p>
                      <p className="text-xs text-gray-500 truncate">{cert.certificationName}</p>
                    </div>
                    <div className="flex items-center gap-2 ml-2">
                      {getExpiryBadge(cert.status, cert.daysUntilExpiry)}
                    </div>
                  </div>
                ))}
                {stats.expiringCertifications.length > 0 && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full text-red-600 hover:text-red-700 hover:bg-red-50"
                    onClick={() => handleNavigation('/training-matrix')}
                  >
                    View training matrix
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Requisitions Awaiting Purchase Order */}
        <Card className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]" style={{ borderRadius: '12px' }}>
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center">
                  <Package className="w-4 h-4 text-blue-600" />
                </div>
                <CardTitle className="text-sm font-medium text-gray-700">Requisitions Awaiting PO</CardTitle>
              </div>
              {requisitionsAwaitingPO.length > 0 && (
                <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                  {requisitionsAwaitingPO.length}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            {requisitionsAwaitingPO.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">No requisitions awaiting PO</p>
            ) : (
              <div className="space-y-2">
                {requisitionsAwaitingPO.map((req) => (
                  <div 
                    key={req.id} 
                    className="flex items-center justify-between p-2 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer"
                    onClick={() => handleNavigation('/orders')}
                    data-testid={`req-awaiting-po-${req.id}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 truncate">{req.requisitionNumber}</p>
                      <p className="text-xs text-gray-500 truncate">{req.supplierName}</p>
                    </div>
                    <div className="flex items-center gap-2 ml-2">
                      <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">
                        {req.daysSinceApproval}d ago
                      </Badge>
                    </div>
                  </div>
                ))}
                {requisitionsAwaitingPO.length > 0 && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full text-blue-600 hover:text-blue-700 hover:bg-blue-50"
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

      {/* Recent Activity */}
      <RecentRequisitions />

      {/* Projects Overview */}
      <ProjectsTable />

      {/* System Updates - Collapsible */}
      <div className="space-y-2">
        <Button 
          variant="ghost" 
          onClick={() => setShowChangeLogs(!showChangeLogs)}
          className="w-full flex items-center justify-between p-4 bg-white rounded-xl shadow-[0_2px_8px_rgba(0,0,0,0.08)] hover:bg-gray-50"
        >
          <span className="text-sm font-medium text-gray-500">System Updates</span>
          {showChangeLogs ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
        {showChangeLogs && <ChangeLogSection />}
      </div>

      {/* Floating Action Button */}
      <FloatingActionButton 
        icon={Plus}
        label="Create New Requisition"
        onClick={() => handleNavigation('/requisitions')}
        size="lg"
        pulsing={true}
        variant="primary"
      />
    </div>
  );
}
