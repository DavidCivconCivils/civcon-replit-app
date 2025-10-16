import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { RecentRequisitions } from "@/components/dashboard/RecentRequisitions";
import { ProjectsTable } from "@/components/dashboard/ProjectsTable";
import { OrderPerformanceStats } from "@/components/dashboard/OrderPerformanceStats";
import ChangeLogSection from "@/components/dashboard/ChangeLogSection";
import { FloatingActionButton } from "@/components/ui/floating-action-button";
import { useQuery } from "@tanstack/react-query";
import { 
  Users, 
  ShoppingCart, 
  Package, 
  TrendingUp, 
  Building2, 
  FileText,
  PoundSterling,
  ArrowRight,
  Plus
} from "lucide-react";
import { useLocation } from "wouter";

interface DashboardStats {
  totalUsers: number;
  totalProjects: number;
  totalSuppliers: number;
  totalRequisitions: number;
  pendingRequisitions: number;
  approvedRequisitions: number;
  totalPurchaseOrders: number;
  monthlySpend: number;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();

  const { data: stats, isLoading: statsLoading } = useQuery<DashboardStats>({
    queryKey: ['/api/dashboard/stats'],
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    gcTime: 10 * 60 * 1000, // Keep in memory for 10 minutes
  });

  if (statsLoading || !stats) {
    return <div className="p-6">Loading dashboard...</div>;
  }

  const handleNavigation = (path: string) => {
    setLocation(path);
  };

  return (
    <div className="space-y-5 container-responsive">
      {/* Dashboard title - 32px bold #1A1A1A */}
      <div>
        <h1 className="text-[32px] font-bold" style={{ color: '#1A1A1A' }}>Dashboard</h1>
      </div>

      {/* Stats Cards - 20px gaps between cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatsCard
          title="Total Users"
          value={stats.totalUsers.toString()}
          icon={Users}
          description="Active system users"
          trend="positive"
          trendValue="+12%"
        />
        <StatsCard
          title="Active Projects"
          value={stats.totalProjects.toString()}
          icon={Building2}
          description="Projects in progress"
          trend="positive"
          trendValue="+8%"
        />
        <StatsCard
          title="Suppliers"
          value={stats.totalSuppliers.toString()}
          icon={Package}
          description="Registered suppliers"
          trend="positive"
          trendValue="+5%"
        />
        <StatsCard
          title="Monthly Spend"
          value={`£${stats.monthlySpend.toLocaleString()}`}
          icon={PoundSterling}
          description="Current month expenditure"
          trend="positive"
          trendValue="+15%"
        />
      </div>

      {/* Requisition Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <StatsCard
          title="Total Requisitions"
          value={stats.totalRequisitions.toString()}
          icon={FileText}
          description="All time requisitions"
        />
        <StatsCard
          title="Pending Approval"
          value={stats.pendingRequisitions.toString()}
          icon={ShoppingCart}
          description="Awaiting approval"
          trend="warning"
          trendValue="-3%"
        />
        <StatsCard
          title="Purchase Orders"
          value={stats.totalPurchaseOrders.toString()}
          icon={TrendingUp}
          description="Generated this month"
          trend="positive"
          trendValue="+18%"
        />
      </div>

      {/* Performance Stats and Quick Actions */}
      <div className="grid-responsive-2">
        <OrderPerformanceStats />
        
        <Card 
          className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
          style={{ borderRadius: '12px' }}
        >
          <CardHeader className="p-6 pb-4">
            <CardTitle className="text-sm font-medium text-gray-500">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="p-6 pt-2 space-y-3">
            {/* Create Requisition Card */}
            <div 
              className="group cursor-pointer bg-white border-0 rounded-xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition-all duration-200 hover:scale-[1.02]"
              onClick={() => handleNavigation('/requisitions')}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0">
                  <FileText className="w-6 h-6 text-blue-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 mb-0.5">Create Requisition</p>
                  <p className="text-[13px] text-gray-400">Submit new purchase request</p>
                </div>
                <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-blue-600 group-hover:translate-x-1 transition-all duration-200 flex-shrink-0" />
              </div>
            </div>

            {/* Manage Projects Card */}
            <div 
              className="group cursor-pointer bg-white border-0 rounded-xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition-all duration-200 hover:scale-[1.02]"
              onClick={() => handleNavigation('/projects')}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-green-50 flex items-center justify-center flex-shrink-0">
                  <Building2 className="w-6 h-6 text-green-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 mb-0.5">Manage Projects</p>
                  <p className="text-[13px] text-gray-400">View and edit projects</p>
                </div>
                <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-green-600 group-hover:translate-x-1 transition-all duration-200 flex-shrink-0" />
              </div>
            </div>

            {/* Supplier Management Card */}
            <div 
              className="group cursor-pointer bg-white border-0 rounded-xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition-all duration-200 hover:scale-[1.02]"
              onClick={() => handleNavigation('/suppliers')}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-orange-50 flex items-center justify-center flex-shrink-0">
                  <Package className="w-6 h-6 text-orange-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 mb-0.5">Supplier Management</p>
                  <p className="text-[13px] text-gray-400">Add and manage suppliers</p>
                </div>
                <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-orange-600 group-hover:translate-x-1 transition-all duration-200 flex-shrink-0" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <RecentRequisitions />

      {/* Projects Overview */}
      <ProjectsTable />

      {/* System Updates - Bottom of Dashboard */}
      <ChangeLogSection />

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