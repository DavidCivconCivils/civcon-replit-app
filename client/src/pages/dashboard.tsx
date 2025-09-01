import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { RecentRequisitions } from "@/components/dashboard/RecentRequisitions";
import { ProjectsTable } from "@/components/dashboard/ProjectsTable";
import { OrderPerformanceStats } from "@/components/dashboard/OrderPerformanceStats";
import ChangeLogSection from "@/components/dashboard/ChangeLogSection";
import { FloatingActionButton } from "@/components/ui/floating-action-button";
import { AnimatedCard, AnimatedCardContent, AnimatedCardHeader, AnimatedCardTitle } from "@/components/ui/animated-card";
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
    <div className="space-y-4 sm:space-y-6 container-responsive">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
        <div>
          <h1>Dashboard</h1>
          <p className="text-responsive-sm text-muted-foreground">
            Welcome back, {user?.firstName || user?.email}
          </p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid-responsive">
        <StatsCard
          title="Total Users"
          value={stats.totalUsers.toString()}
          icon={Users}
          description="Active system users"
        />
        <StatsCard
          title="Active Projects"
          value={stats.totalProjects.toString()}
          icon={Building2}
          description="Projects in progress"
        />
        <StatsCard
          title="Suppliers"
          value={stats.totalSuppliers.toString()}
          icon={Package}
          description="Registered suppliers"
        />
        <StatsCard
          title="Monthly Spend"
          value={`£${stats.monthlySpend.toLocaleString()}`}
          icon={PoundSterling}
          description="Current month expenditure"
        />
      </div>

      {/* Requisition Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 md:gap-6">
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
        />
        <StatsCard
          title="Purchase Orders"
          value={stats.totalPurchaseOrders.toString()}
          icon={TrendingUp}
          description="Generated this month"
          trend="positive"
        />
      </div>

      {/* Performance Stats and Quick Actions */}
      <div className="grid-responsive-2">
        <OrderPerformanceStats />
        
        <AnimatedCard variant="elevated" hover={true}>
          <AnimatedCardHeader>
            <AnimatedCardTitle className="text-responsive-lg">Quick Actions</AnimatedCardTitle>
          </AnimatedCardHeader>
          <AnimatedCardContent className="space-y-3">
            <div 
              className="flex items-center justify-between spacing-responsive-sm rounded-lg border hover:bg-accent transition-all duration-200 cursor-pointer touch-target-48 hover:translate-x-2 hover:shadow-md group animate-slide-up"
              onClick={() => handleNavigation('/requisitions')}
            >
              <div className="flex items-center gap-2 sm:gap-3">
                <FileText className="icon-responsive-md text-blue-600 flex-shrink-0 group-hover:scale-110 transition-transform duration-200" />
                <div className="min-w-0">
                  <p className="text-responsive-sm font-medium group-hover:text-blue-600 transition-colors">Create Requisition</p>
                  <p className="text-responsive-xs text-muted-foreground">Submit new purchase request</p>
                </div>
              </div>
              <ArrowRight className="icon-responsive-sm flex-shrink-0 text-muted-foreground group-hover:text-blue-600 group-hover:translate-x-1 transition-all duration-200" />
            </div>

            <div 
              className="flex items-center justify-between spacing-responsive-sm rounded-lg border hover:bg-accent transition-all duration-200 cursor-pointer touch-target-48 hover:translate-x-2 hover:shadow-md group animate-slide-up"
              style={{ animationDelay: '100ms' }}
              onClick={() => handleNavigation('/projects')}
            >
              <div className="flex items-center gap-2 sm:gap-3">
                <Building2 className="icon-responsive-md text-green-600 flex-shrink-0 group-hover:scale-110 transition-transform duration-200" />
                <div className="min-w-0">
                  <p className="text-responsive-sm font-medium group-hover:text-green-600 transition-colors">Manage Projects</p>
                  <p className="text-responsive-xs text-muted-foreground">View and edit projects</p>
                </div>
              </div>
              <ArrowRight className="icon-responsive-sm flex-shrink-0 text-muted-foreground group-hover:text-green-600 group-hover:translate-x-1 transition-all duration-200" />
            </div>

            <div 
              className="flex items-center justify-between spacing-responsive-sm rounded-lg border hover:bg-accent transition-all duration-200 cursor-pointer touch-target-48 hover:translate-x-2 hover:shadow-md group animate-slide-up"
              style={{ animationDelay: '200ms' }}
              onClick={() => handleNavigation('/suppliers')}
            >
              <div className="flex items-center gap-2 sm:gap-3">
                <Package className="icon-responsive-md text-orange-600 flex-shrink-0 group-hover:scale-110 transition-transform duration-200" />
                <div className="min-w-0">
                  <p className="text-responsive-sm font-medium group-hover:text-orange-600 transition-colors">Supplier Management</p>
                  <p className="text-responsive-xs text-muted-foreground">Add and manage suppliers</p>
                </div>
              </div>
              <ArrowRight className="icon-responsive-sm flex-shrink-0 text-muted-foreground group-hover:text-orange-600 group-hover:translate-x-1 transition-all duration-200" />
            </div>
          </AnimatedCardContent>
        </AnimatedCard>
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