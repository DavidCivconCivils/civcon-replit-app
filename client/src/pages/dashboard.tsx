import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { RecentRequisitions } from "@/components/dashboard/RecentRequisitions";
import { ProjectsTable } from "@/components/dashboard/ProjectsTable";
import { OrderPerformanceStats } from "@/components/dashboard/OrderPerformanceStats";
import { useQuery } from "@tanstack/react-query";
import { 
  Users, 
  ShoppingCart, 
  Package, 
  TrendingUp, 
  Building2, 
  FileText,
  PoundSterling,
  ArrowRight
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back, {user?.firstName || user?.email}
          </p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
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
      <div className="grid gap-4 md:grid-cols-3">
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
      <div className="grid gap-6 md:grid-cols-2">
        <OrderPerformanceStats />
        
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div 
              className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent transition-colors cursor-pointer"
              onClick={() => handleNavigation('/requisitions')}
            >
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-blue-600" />
                <div>
                  <p className="font-medium">Create Requisition</p>
                  <p className="text-sm text-muted-foreground">Submit new purchase request</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </div>

            <div 
              className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent transition-colors cursor-pointer"
              onClick={() => handleNavigation('/projects')}
            >
              <div className="flex items-center gap-3">
                <Building2 className="h-5 w-5 text-green-600" />
                <div>
                  <p className="font-medium">Manage Projects</p>
                  <p className="text-sm text-muted-foreground">View and edit projects</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </div>

            <div 
              className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent transition-colors cursor-pointer"
              onClick={() => handleNavigation('/suppliers')}
            >
              <div className="flex items-center gap-3">
                <Package className="h-5 w-5 text-orange-600" />
                <div>
                  <p className="font-medium">Supplier Management</p>
                  <p className="text-sm text-muted-foreground">Add and manage suppliers</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <RecentRequisitions />

      {/* Projects Overview */}
      <ProjectsTable />
    </div>
  );
}