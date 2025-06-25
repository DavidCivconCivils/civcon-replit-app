
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { Project, Requisition, PurchaseOrder } from "@shared/schema";
import StatsCard from "@/components/dashboard/StatsCard";
import ProjectsTable from "@/components/dashboard/ProjectsTable";
import RecentRequisitions from "@/components/dashboard/RecentRequisitions";
import { 
  HardHat, 
  FileText, 
  Building2, 
  ShoppingCart, 
  Plus, 
  Building, 
  UserPen, 
  BarChart3,
  Wrench,
  Truck,
  Clock,
  TrendingUp,
  AlertTriangle,
  CheckCircle2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function Dashboard() {
  const { user } = useAuth();
  const [currentDate] = useState(new Date().toLocaleDateString('en-US', { 
    weekday: 'long',
    month: 'long', 
    day: 'numeric', 
    year: 'numeric' 
  }));

  // Fetch data for dashboard
  const { data: projects } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  const { data: requisitions } = useQuery<Requisition[]>({
    queryKey: ['/api/requisitions'],
  });

  const { data: suppliers } = useQuery<Requisition[]>({
    queryKey: ['/api/suppliers'],
  });

  const { data: purchaseOrders } = useQuery<PurchaseOrder[]>({
    queryKey: ['/api/purchase-orders'],
  });

  // Calculate stats
  const activeProjects = projects?.filter(p => p.status === 'active').length || 0;
  const pendingRequisitions = requisitions?.filter(r => r.status === 'pending').length || 0;
  const activeSuppliers = suppliers?.length || 0;
  const totalPurchaseOrderValue = purchaseOrders?.reduce((total, po) => total + parseFloat(po.totalAmount || '0'), 0) || 0;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero Header */}
      <div className="page-header">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="page-title flex items-center gap-3">
              <HardHat className="h-8 w-8 text-orange-400" />
              Site Control Dashboard
            </h1>
            <p className="page-subtitle flex items-center gap-2">
              <Clock className="h-4 w-4" />
              {currentDate} • Welcome back, {user?.firstName}
            </p>
          </div>
          <div className="hidden md:flex items-center space-x-4">
            <div className="flex items-center space-x-2 bg-white/10 rounded-lg px-4 py-2">
              <CheckCircle2 className="h-4 w-4 text-green-400" />
              <span className="text-sm font-medium">All Systems Online</span>
            </div>
          </div>
        </div>
      </div>
      
      <div className="p-6 space-y-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatsCard 
            title="Active Projects" 
            value={activeProjects} 
            icon={<Building2 size={20} />} 
            iconBackgroundColor="#e74c3c" 
          />
          
          <StatsCard 
            title="Pending Requisitions" 
            value={pendingRequisitions} 
            icon={<FileText size={20} />} 
            iconBackgroundColor="#f39c12" 
          />
          
          <StatsCard 
            title="Active Suppliers" 
            value={activeSuppliers} 
            icon={<Truck size={20} />} 
            iconBackgroundColor="#27ae60" 
          />
          
          <StatsCard 
            title="Purchase Orders" 
            value={`£${totalPurchaseOrderValue.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} 
            icon={<ShoppingCart size={20} />} 
            iconBackgroundColor="#3498db" 
          />
        </div>
        
        {/* Alert Banner */}
        {pendingRequisitions > 0 && (
          <div className="construction-warning rounded-lg">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5" />
              <div>
                <p className="font-semibold">Attention Required</p>
                <p className="text-sm opacity-90">
                  {pendingRequisitions} requisition{pendingRequisitions !== 1 ? 's' : ''} pending approval
                </p>
              </div>
            </div>
          </div>
        )}
        
        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Project Overview - Takes 2 columns */}
          <div className="lg:col-span-2">
            <ProjectsTable />
          </div>
          
          {/* Quick Actions & Recent Activity */}
          <div className="space-y-6">
            {/* Quick Actions */}
            <div className="construction-card rivet-pattern">
              <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wide">
                    Quick Actions
                  </h3>
                  <Wrench className="h-5 w-5 text-orange-500" />
                </div>
                <div className="space-y-3">
                  <Link href="/requisitions?new=true">
                    <a className="construction-button flex items-center justify-center p-4 rounded-lg w-full">
                      <Plus className="mr-3 h-5 w-5" />
                      <span className="font-bold">New Requisition</span>
                    </a>
                  </Link>
                  <Link href="/projects?new=true">
                    <a className="flex items-center p-3 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg transition-colors w-full">
                      <Building className="mr-3 h-5 w-5" />
                      <span className="font-semibold">Add Project</span>
                    </a>
                  </Link>
                  <Link href="/suppliers?new=true">
                    <a className="flex items-center p-3 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg transition-colors w-full">
                      <UserPen className="mr-3 h-5 w-5" />
                      <span className="font-semibold">Add Supplier</span>
                    </a>
                  </Link>
                  <Link href="/reports">
                    <a className="flex items-center p-3 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg transition-colors w-full">
                      <BarChart3 className="mr-3 h-5 w-5" />
                      <span className="font-semibold">Generate Reports</span>
                    </a>
                  </Link>
                </div>
              </div>
            </div>

            {/* Featured Project */}
            <div className="construction-card rivet-pattern">
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-lg font-bold text-gray-900 uppercase tracking-wide">
                    Featured Project
                  </h4>
                  <TrendingUp className="h-5 w-5 text-green-500" />
                </div>
                <div className="relative rounded-lg overflow-hidden h-32 bg-gradient-to-br from-gray-800 to-gray-900">
                  <img 
                    src="https://images.unsplash.com/photo-1503594384566-461fe158e797?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=900&h=300" 
                    alt="Construction site overview" 
                    className="absolute inset-0 w-full h-full object-cover opacity-80"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
                  
                  {projects && projects.length > 0 && (
                    <div className="absolute bottom-0 left-0 p-4 text-white">
                      <h4 className="font-bold text-lg mb-1">{projects[0].name}</h4>
                      <p className="text-sm opacity-90 font-mono">
                        Contract: {projects[0].contractNumber}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <div className="construction-status-active">
                          {projects[0].status}
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {/* Decorative construction elements */}
                  <div className="absolute top-2 right-2 w-3 h-3 bg-orange-500 rounded-full opacity-60" />
                  <div className="absolute top-2 right-8 w-2 h-2 bg-orange-500 rounded-full opacity-40" />
                </div>
              </div>
            </div>

            {/* Recent Requisitions */}
            <RecentRequisitions />
          </div>
        </div>

        {/* Bottom Caution Stripe */}
        <div className="caution-stripe" />
      </div>
    </div>
  );
}
