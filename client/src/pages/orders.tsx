import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { formatCurrency, formatDate, apiRequest, getStatusConfig, getRequisitionStatusConfig, HELP_CONTENT } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { 
  ResponsiveTable, 
  ResponsiveTableHeader, 
  ResponsiveTableBody, 
  ResponsiveTableRow, 
  ResponsiveTableHead, 
  ResponsiveTableCell,
  ResponsiveTableActions
} from "@/components/ui/responsive-table";
import { 
  AlertDialog, 
  AlertDialogAction, 
  AlertDialogCancel, 
  AlertDialogContent, 
  AlertDialogDescription, 
  AlertDialogFooter, 
  AlertDialogHeader, 
  AlertDialogTitle 
} from "@/components/ui/alert-dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { PerformanceBadge } from "@/components/ui/performance-badge";
import { EmailDeliveryIndicator } from "@/components/orders/EmailDeliveryIndicator";
import { 
  Plus, 
  Search, 
  Filter, 
  Eye, 
  Edit, 
  Trash2, 
  Mail, 
  FileDown, 
  Package, 
  Calendar, 
  Building2, 
  User, 
  ShoppingCart,
  TrendingUp,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Layers,
  RefreshCw,
  X,
  ArrowRight
} from "lucide-react";
import { PurchaseOrderForm } from "@/components/orders/PurchaseOrderForm";
import { PurchaseOrderPreview } from "@/components/orders/PurchaseOrderPreview";
import { RequisitionPreview } from "@/components/requisitions/RequisitionPreview";
import { RequisitionApprovalDialog } from "@/components/requisitions/RequisitionApprovalDialog";
import { PurchaseOrderEdit } from "@/components/orders/PurchaseOrderEdit";
import { PurchaseOrderDeleteConfirmation } from "@/components/orders/PurchaseOrderDeleteConfirmation";
import type { PurchaseOrder, Requisition, Project, Supplier } from "@shared/schema";

export default function Orders() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [location, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState("pending");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [supplierFilter, setSupplierFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<number | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [selectedRequisition, setSelectedRequisition] = useState<number | null>(null);
  const [isRequisitionPreviewOpen, setIsRequisitionPreviewOpen] = useState(false);
  const [requisitionToApprove, setRequisitionToApprove] = useState<number | null>(null);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [shouldSendEmailAfterApproval, setShouldSendEmailAfterApproval] = useState(false);
  const [editPurchaseOrderId, setEditPurchaseOrderId] = useState<number | null>(null);
  const [isPurchaseOrderEditOpen, setIsPurchaseOrderEditOpen] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<PurchaseOrder | null>(null);
  const [isDeleteConfirmationOpen, setIsDeleteConfirmationOpen] = useState(false);
  const [selectedOrders, setSelectedOrders] = useState<number[]>([]);

  const queryClient = useQueryClient();

  // Check user permissions
  const isFinanceOrAdmin = user?.role === "finance" || user?.role === "admin";
  const canViewPurchaseOrders = isFinanceOrAdmin;
  const canCreatePurchaseOrders = isFinanceOrAdmin;
  const canSendEmails = isFinanceOrAdmin;

  // Fetch data
  const { data: purchaseOrders = [], isLoading: isLoadingOrders } = useQuery({
    queryKey: ['/api/purchase-orders'],
    enabled: canViewPurchaseOrders,
  });

  const { data: requisitions = [], isLoading: isLoadingRequisitions } = useQuery({
    queryKey: ['/api/requisitions'],
  });

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
  });

  const { data: emailStatuses = {} } = useQuery({
    queryKey: ['/api/purchase-orders/email-status'],
    enabled: canSendEmails,
  });

  // Filter functions
  const getFilteredPurchaseOrders = () => {
    return purchaseOrders.filter((order: PurchaseOrder) => {
      const matchesSearch = searchTerm === "" || 
        order.poNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        order.project?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        order.supplier?.name?.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesStatus = statusFilter === "all" || order.status === statusFilter;
      const matchesSupplier = supplierFilter === "all" || order.supplierId?.toString() === supplierFilter;
      const matchesProject = projectFilter === "all" || order.projectId?.toString() === projectFilter;

      return matchesSearch && matchesStatus && matchesSupplier && matchesProject;
    });
  };

  const getFilteredRequisitions = () => {
    return requisitions.filter((req: Requisition) => {
      const matchesSearch = searchTerm === "" || 
        req.requisitionNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        req.project?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        req.supplier?.name?.toLowerCase().includes(searchTerm.toLowerCase());

      if (activeTab === "pending") {
        return matchesSearch && req.status === "Pending";
      } else if (activeTab === "approved") {
        return matchesSearch && req.status === "approved";
      } else if (activeTab === "my-requisitions") {
        return matchesSearch && req.requestedById === user?.id;
      }

      return matchesSearch;
    });
  };

  // Order details query
  const { data: orderDetails, isLoading: isLoadingDetails } = useQuery({
    queryKey: ['/api/purchase-orders', selectedOrder],
    enabled: !!selectedOrder,
  });

  // Purchase order mutations
  const generatePdfMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const response = await apiRequest("GET", `/api/purchase-orders/${orderId}/pdf`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PO-${orderId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
    onError: (error: Error) => {
      toast({
        title: "Error generating PDF",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const generateWCSMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const response = await apiRequest("GET", `/api/purchase-orders/${orderId}/wcs-export`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PO-${orderId}_WCS_Export.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
    onSuccess: () => {
      toast({
        title: "WCS Export Generated",
        description: "Excel file has been downloaded successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error generating WCS export",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const emailPurchaseOrderMutation = useMutation({
    mutationFn: async (orderId: number) => {
      return await apiRequest("POST", `/api/purchase-orders/${orderId}/email`);
    },
    onSuccess: (_, orderId) => {
      toast({
        title: "Purchase Order Sent",
        description: "Purchase order has been emailed to the supplier successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to send email",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const approveRequisitionMutation = useMutation({
    mutationFn: async ({ id, notes }: { id: number; notes?: string }) => {
      return await apiRequest("POST", `/api/requisitions/${id}/approve`, { notes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      setShowApprovalDialog(false);
      setRequisitionToApprove(null);
      toast({
        title: "Requisition Approved",
        description: "The requisition has been approved successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to approve requisition",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const deletePurchaseOrderMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: number; reason: string }) => {
      return await apiRequest("DELETE", `/api/purchase-orders/${id}`, { reason });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      setIsDeleteConfirmationOpen(false);
      setOrderToDelete(null);
      toast({
        title: "Purchase Order Deleted",
        description: "The purchase order has been deleted successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to delete purchase order",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Event handlers
  const handlePreview = (orderId: number) => {
    setSelectedOrder(orderId);
    setIsPreviewOpen(true);
  };

  const handleClosePreview = () => {
    setIsPreviewOpen(false);
    setSelectedOrder(null);
  };

  const handleRequisitionPreview = (requisitionId: number) => {
    setSelectedRequisition(requisitionId);
    setIsRequisitionPreviewOpen(true);
  };

  const handleCloseRequisitionPreview = () => {
    setIsRequisitionPreviewOpen(false);
    setSelectedRequisition(null);
  };

  const handleApproveRequisition = (requisitionId: number) => {
    setRequisitionToApprove(requisitionId);
    setShowApprovalDialog(true);
  };

  const handleEditPurchaseOrder = (orderId: number) => {
    setEditPurchaseOrderId(orderId);
    setIsPurchaseOrderEditOpen(true);
  };

  const handleDeletePurchaseOrder = (order: PurchaseOrder) => {
    setOrderToDelete(order);
    setIsDeleteConfirmationOpen(true);
  };

  const clearFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setSupplierFilter("all");
    setProjectFilter("all");
  };

  // Statistics
  const stats = {
    totalOrders: purchaseOrders.length,
    pendingRequisitions: requisitions.filter((req: Requisition) => req.status === "Pending").length,
    approvedRequisitions: requisitions.filter((req: Requisition) => req.status === "approved").length,
    totalValue: purchaseOrders.reduce((sum: number, order: PurchaseOrder) => 
      sum + parseFloat(order.totalAmount || "0"), 0
    )
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50">
      <div className="container mx-auto px-4 py-8 space-y-8">
        {/* Header Section */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg">
                  <ShoppingCart className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent">
                    Purchase Orders
                  </h1>
                  <p className="text-slate-600">Manage procurement and requisitions</p>
                </div>
                <HelpTooltip 
                  content={HELP_CONTENT.processes.purchaseOrderFlow}
                  side="right"
                />
              </div>
            </div>

            {canCreatePurchaseOrders && (
              <Button 
                onClick={() => setIsFormOpen(true)} 
                className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 px-6 py-3"
                size="lg"
              >
                <Plus className="mr-2 h-5 w-5" />
                Create Purchase Order
              </Button>
            )}
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <p className="text-blue-700 font-medium text-sm">Total Orders</p>
                  <p className="text-3xl font-bold text-blue-900">{stats.totalOrders}</p>
                </div>
                <div className="p-3 bg-blue-500 rounded-xl">
                  <FileText className="h-6 w-6 text-white" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-amber-50 to-amber-100 border-amber-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <p className="text-amber-700 font-medium text-sm">Pending Requisitions</p>
                  <p className="text-3xl font-bold text-amber-900">{stats.pendingRequisitions}</p>
                </div>
                <div className="p-3 bg-amber-500 rounded-xl">
                  <Clock className="h-6 w-6 text-white" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <p className="text-green-700 font-medium text-sm">Approved Requisitions</p>
                  <p className="text-3xl font-bold text-green-900">{stats.approvedRequisitions}</p>
                </div>
                <div className="p-3 bg-green-500 rounded-xl">
                  <CheckCircle2 className="h-6 w-6 text-white" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200 hover:shadow-lg transition-all duration-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <p className="text-purple-700 font-medium text-sm">Total Value</p>
                  <p className="text-3xl font-bold text-purple-900">{formatCurrency(stats.totalValue)}</p>
                </div>
                <div className="p-3 bg-purple-500 rounded-xl">
                  <TrendingUp className="h-6 w-6 text-white" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Process Overview */}
        <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200">
          <CardContent className="p-6">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-blue-500 rounded-lg">
                <Layers className="h-5 w-5 text-white" />
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold text-blue-900">Procurement Process Overview</h3>
                <p className="text-blue-800 text-sm leading-relaxed">
                  {HELP_CONTENT.processes.requisitionFlow}
                </p>
                <div className="flex items-center gap-2 mt-3">
                  <HelpTooltip 
                    content={HELP_CONTENT.processes.approvalWorkflow}
                    side="right"
                  />
                  <span className="text-xs text-blue-700">Need help with the approval workflow?</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Search and Filters */}
        <Card className="bg-white shadow-sm border border-slate-200">
          <CardContent className="p-6">
            <div className="space-y-4">
              <div className="flex flex-col lg:flex-row gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 h-4 w-4" />
                    <Input
                      placeholder="Search orders, requisitions, projects, or suppliers..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10 bg-slate-50 border-slate-200 focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setShowFilters(!showFilters)}
                    className="border-slate-200 hover:bg-slate-50"
                  >
                    <Filter className="mr-2 h-4 w-4" />
                    Filters
                    {(statusFilter !== "all" || supplierFilter !== "all" || projectFilter !== "all") && (
                      <Badge variant="secondary" className="ml-2 h-5 w-5 p-0 text-xs">
                        {[statusFilter, supplierFilter, projectFilter].filter(f => f !== "all").length}
                      </Badge>
                    )}
                  </Button>

                  {(statusFilter !== "all" || supplierFilter !== "all" || projectFilter !== "all") && (
                    <Button
                      variant="ghost"
                      onClick={clearFilters}
                      className="text-slate-600 hover:text-slate-900"
                    >
                      <X className="mr-2 h-4 w-4" />
                      Clear
                    </Button>
                  )}
                </div>
              </div>

              {showFilters && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-slate-700">Status</Label>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="All statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="draft">Draft</SelectItem>
                        <SelectItem value="issued">Issued</SelectItem>
                        <SelectItem value="confirmed">Confirmed</SelectItem>
                        <SelectItem value="delivered">Delivered</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="cancelled">Cancelled</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-slate-700">Supplier</Label>
                    <Select value={supplierFilter} onValueChange={setSupplierFilter}>
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="All suppliers" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Suppliers</SelectItem>
                        {suppliers.map((supplier) => (
                          <SelectItem key={supplier.id} value={supplier.id.toString()}>
                            {supplier.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-slate-700">Project</Label>
                    <Select value={projectFilter} onValueChange={setProjectFilter}>
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="All projects" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Projects</SelectItem>
                        {projects.map((project) => (
                          <SelectItem key={project.id} value={project.id.toString()}>
                            {project.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Main Content Tabs */}
        <Tabs defaultValue={canViewPurchaseOrders ? "orders" : "my-requisitions"} value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="bg-white rounded-lg border border-slate-200 p-1">
            <TabsList className="grid w-full grid-cols-4 bg-slate-100 rounded-lg">
              {canViewPurchaseOrders && (
                <TabsTrigger 
                  value="orders" 
                  className="data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all duration-200"
                >
                  <Package className="mr-2 h-4 w-4" />
                  Purchase Orders
                </TabsTrigger>
              )}
              <TabsTrigger 
                value="pending" 
                className="data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all duration-200"
              >
                <Clock className="mr-2 h-4 w-4" />
                Pending
                {stats.pendingRequisitions > 0 && (
                  <Badge variant="secondary" className="ml-2 h-5 w-5 p-0 text-xs">
                    {stats.pendingRequisitions}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger 
                value="approved" 
                className="data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all duration-200"
              >
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Approved
              </TabsTrigger>
              <TabsTrigger 
                value="my-requisitions" 
                className="data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all duration-200"
              >
                <User className="mr-2 h-4 w-4" />
                My Requisitions
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Purchase Orders Tab */}
          {canViewPurchaseOrders && (
            <TabsContent value="orders" className="mt-6">
              <Card className="bg-white shadow-sm border border-slate-200">
                <CardHeader className="border-b border-slate-100 bg-slate-50/50">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-slate-900">
                      <Package className="h-5 w-5 text-blue-600" />
                      Purchase Orders
                      <Badge variant="outline" className="ml-2">
                        {getFilteredPurchaseOrders().length} orders
                      </Badge>
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] })}
                      className="text-slate-600 hover:text-slate-900"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {isLoadingOrders ? (
                    <div className="p-12 text-center">
                      <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-r-transparent"></div>
                      <p className="mt-4 text-slate-600">Loading purchase orders...</p>
                    </div>
                  ) : getFilteredPurchaseOrders().length === 0 ? (
                    <div className="p-12 text-center">
                      <Package className="h-12 w-12 text-slate-400 mx-auto mb-4" />
                      <h3 className="text-lg font-medium text-slate-900 mb-2">No purchase orders found</h3>
                      <p className="text-slate-600 mb-6">
                        {searchTerm ? "Try adjusting your search or filters." : "Get started by creating your first purchase order."}
                      </p>
                      {canCreatePurchaseOrders && !searchTerm && (
                        <Button onClick={() => setIsFormOpen(true)} className="bg-blue-600 hover:bg-blue-700">
                          <Plus className="mr-2 h-4 w-4" />
                          Create Purchase Order
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="overflow-hidden">
                      <ResponsiveTable>
                        <ResponsiveTableHeader>
                          <ResponsiveTableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                            <ResponsiveTableHead essential className="font-semibold text-slate-700">PO Number</ResponsiveTableHead>
                            <ResponsiveTableHead optional className="font-semibold text-slate-700">Project</ResponsiveTableHead>
                            <ResponsiveTableHead optional className="font-semibold text-slate-700">Supplier</ResponsiveTableHead>
                            <ResponsiveTableHead essential className="font-semibold text-slate-700">Amount</ResponsiveTableHead>
                            <ResponsiveTableHead optional className="font-semibold text-slate-700">Issue Date</ResponsiveTableHead>
                            <ResponsiveTableHead essential className="font-semibold text-slate-700">Status</ResponsiveTableHead>
                            <ResponsiveTableHead essential className="text-right font-semibold text-slate-700">Actions</ResponsiveTableHead>
                          </ResponsiveTableRow>
                        </ResponsiveTableHeader>
                        <ResponsiveTableBody>
                          {getFilteredPurchaseOrders().map((order: PurchaseOrder) => (
                            <ResponsiveTableRow key={order.id} className="hover:bg-slate-50/50 transition-colors group">
                              <ResponsiveTableCell essential className="font-mono font-medium text-slate-900">
                                {order.poNumber}
                              </ResponsiveTableCell>
                              <ResponsiveTableCell optional>
                                <div className="space-y-1">
                                  <div className="font-medium text-slate-900">{order.project?.name || "N/A"}</div>
                                  {order.project?.contractNumber && (
                                    <div className="text-xs text-slate-500 font-mono">{order.project.contractNumber}</div>
                                  )}
                                </div>
                              </ResponsiveTableCell>
                              <ResponsiveTableCell optional>
                                <div className="font-medium text-slate-900">{order.supplier?.name || "N/A"}</div>
                              </ResponsiveTableCell>
                              <ResponsiveTableCell essential className="font-mono font-semibold text-slate-900">
                                {formatCurrency(parseFloat(order.totalAmount || "0"))}
                              </ResponsiveTableCell>
                              <ResponsiveTableCell optional className="text-slate-600">
                                {order.issueDate ? formatDate(order.issueDate) : "N/A"}
                              </ResponsiveTableCell>
                              <ResponsiveTableCell essential>
                                <div className="flex items-center gap-2">
                                  <StatusBadge status={order.status || "draft"} />
                                  {canSendEmails && (
                                    <EmailDeliveryIndicator 
                                      emailStatus={emailStatuses[order.id]} 
                                      size="sm"
                                    />
                                  )}
                                </div>
                              </ResponsiveTableCell>
                              <ResponsiveTableCell essential className="text-right">
                                <ResponsiveTableActions>
                                  <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    onClick={() => handlePreview(order.id)}
                                    className="hover:bg-blue-50 hover:text-blue-600 transition-colors"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  {isFinanceOrAdmin && (
                                    <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      onClick={() => handleEditPurchaseOrder(order.id)}
                                      className="hover:bg-amber-50 hover:text-amber-600 transition-colors"
                                    >
                                      <Edit className="h-4 w-4" />
                                    </Button>
                                  )}
                                  {canSendEmails && (
                                    <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      onClick={() => emailPurchaseOrderMutation.mutate(order.id)}
                                      disabled={emailPurchaseOrderMutation.isPending}
                                      className="hover:bg-green-50 hover:text-green-600 transition-colors"
                                    >
                                      <Mail className="h-4 w-4" />
                                    </Button>
                                  )}
                                  {isFinanceOrAdmin && (
                                    <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      onClick={() => handleDeletePurchaseOrder(order)}
                                      className="hover:bg-red-50 hover:text-red-600 transition-colors"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  )}
                                </ResponsiveTableActions>
                              </ResponsiveTableCell>
                            </ResponsiveTableRow>
                          ))}
                        </ResponsiveTableBody>
                      </ResponsiveTable>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Requisitions Tabs */}
          {["pending", "approved", "my-requisitions"].map((tabValue) => (
            <TabsContent key={tabValue} value={tabValue} className="mt-6">
              <Card className="bg-white shadow-sm border border-slate-200">
                <CardHeader className="border-b border-slate-100 bg-slate-50/50">
                  <CardTitle className="flex items-center gap-2 text-slate-900">
                    {tabValue === "pending" && <Clock className="h-5 w-5 text-amber-600" />}
                    {tabValue === "approved" && <CheckCircle2 className="h-5 w-5 text-green-600" />}
                    {tabValue === "my-requisitions" && <User className="h-5 w-5 text-blue-600" />}
                    {tabValue === "pending" && "Pending Requisitions"}
                    {tabValue === "approved" && "Approved Requisitions"}
                    {tabValue === "my-requisitions" && "My Requisitions"}
                    <Badge variant="outline" className="ml-2">
                      {getFilteredRequisitions().length} requisitions
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  {isLoadingRequisitions ? (
                    <div className="p-12 text-center">
                      <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-r-transparent"></div>
                      <p className="mt-4 text-slate-600">Loading requisitions...</p>
                    </div>
                  ) : getFilteredRequisitions().length === 0 ? (
                    <div className="p-12 text-center">
                      <FileText className="h-12 w-12 text-slate-400 mx-auto mb-4" />
                      <h3 className="text-lg font-medium text-slate-900 mb-2">No requisitions found</h3>
                      <p className="text-slate-600">
                        {searchTerm ? "Try adjusting your search terms." : `No ${tabValue.replace("-", " ")} at the moment.`}
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-hidden">
                      <ResponsiveTable>
                        <ResponsiveTableHeader>
                          <ResponsiveTableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                            <ResponsiveTableHead essential className="font-semibold text-slate-700">Requisition #</ResponsiveTableHead>
                            <ResponsiveTableHead optional className="font-semibold text-slate-700">Project</ResponsiveTableHead>
                            <ResponsiveTableHead optional className="font-semibold text-slate-700">Supplier</ResponsiveTableHead>
                            <ResponsiveTableHead essential className="font-semibold text-slate-700">Amount</ResponsiveTableHead>
                            <ResponsiveTableHead optional className="font-semibold text-slate-700">Request Date</ResponsiveTableHead>
                            <ResponsiveTableHead essential className="font-semibold text-slate-700">Status</ResponsiveTableHead>
                            <ResponsiveTableHead essential className="text-right font-semibold text-slate-700">Actions</ResponsiveTableHead>
                          </ResponsiveTableRow>
                        </ResponsiveTableHeader>
                        <ResponsiveTableBody>
                          {getFilteredRequisitions().map((requisition: Requisition) => (
                            <ResponsiveTableRow key={requisition.id} className="hover:bg-slate-50/50 transition-colors group">
                              <ResponsiveTableCell essential className="font-mono font-medium text-slate-900">
                                {requisition.requisitionNumber}
                              </ResponsiveTableCell>
                              <ResponsiveTableCell optional>
                                <div className="space-y-1">
                                  <div className="font-medium text-slate-900">{requisition.project?.name || "N/A"}</div>
                                  {requisition.project?.contractNumber && (
                                    <div className="text-xs text-slate-500 font-mono">{requisition.project.contractNumber}</div>
                                  )}
                                </div>
                              </ResponsiveTableCell>
                              <ResponsiveTableCell optional>
                                <div className="font-medium text-slate-900">{requisition.supplier?.name || "N/A"}</div>
                              </ResponsiveTableCell>
                              <ResponsiveTableCell essential className="font-mono font-semibold text-slate-900">
                                {formatCurrency(parseFloat(requisition.totalAmount || "0"))}
                              </ResponsiveTableCell>
                              <ResponsiveTableCell optional className="text-slate-600">
                                {requisition.requestDate ? formatDate(requisition.requestDate) : "N/A"}
                              </ResponsiveTableCell>
                              <ResponsiveTableCell essential>
                                <StatusBadge status={requisition.status || "pending"} />
                              </ResponsiveTableCell>
                              <ResponsiveTableCell essential className="text-right">
                                <ResponsiveTableActions>
                                  <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    onClick={() => handleRequisitionPreview(requisition.id)}
                                    className="hover:bg-blue-50 hover:text-blue-600 transition-colors"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  {isFinanceOrAdmin && requisition.status === "Pending" && (
                                    <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      onClick={() => handleApproveRequisition(requisition.id)}
                                      className="hover:bg-green-50 hover:text-green-600 transition-colors"
                                    >
                                      <CheckCircle2 className="h-4 w-4" />
                                    </Button>
                                  )}
                                </ResponsiveTableActions>
                              </ResponsiveTableCell>
                            </ResponsiveTableRow>
                          ))}
                        </ResponsiveTableBody>
                      </ResponsiveTable>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      </div>

      {/* Dialogs */}
      <PurchaseOrderForm isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} />

      <Dialog open={isPreviewOpen} onOpenChange={handleClosePreview}>
        <DialogContent className="sm:max-w-6xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Purchase Order Preview
            </DialogTitle>
          </DialogHeader>
          {isLoadingDetails ? (
            <div className="p-8 text-center">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
              <p className="mt-2 text-slate-600">Loading details...</p>
            </div>
          ) : orderDetails ? (
            <PurchaseOrderPreview 
              data={orderDetails} 
              onExportPdf={() => generatePdfMutation.mutate(orderDetails.id)}
              onExportWCS={() => generateWCSMutation.mutate(orderDetails.id)}
              onEmail={isFinanceOrAdmin ? () => {
                toast({
                  title: "Sending email...",
                  description: "Emailing purchase order to supplier",
                });
                emailPurchaseOrderMutation.mutate(orderDetails.id);
              } : undefined}
            />
          ) : (
            <p className="text-slate-600">Could not load purchase order details.</p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isRequisitionPreviewOpen} onOpenChange={handleCloseRequisitionPreview}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Requisition Preview
            </DialogTitle>
          </DialogHeader>
          {selectedRequisition && (
            <RequisitionPreview requisitionId={selectedRequisition} />
          )}
        </DialogContent>
      </Dialog>

      {requisitionToApprove && (
        <RequisitionApprovalDialog
          isOpen={showApprovalDialog}
          onClose={() => {
            setShowApprovalDialog(false);
            setRequisitionToApprove(null);
          }}
          requisitionId={requisitionToApprove}
          onApprove={(notes) => approveRequisitionMutation.mutate({ id: requisitionToApprove, notes })}
          isApproving={approveRequisitionMutation.isPending}
          shouldSendEmail={shouldSendEmailAfterApproval}
          onSendEmailChange={setShouldSendEmailAfterApproval}
        />
      )}

      {editPurchaseOrderId && (
        <Dialog open={isPurchaseOrderEditOpen} onOpenChange={setIsPurchaseOrderEditOpen}>
          <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit className="h-5 w-5" />
                Edit Purchase Order
              </DialogTitle>
            </DialogHeader>
            <PurchaseOrderEdit
              purchaseOrderId={editPurchaseOrderId}
              onClose={() => {
                setIsPurchaseOrderEditOpen(false);
                setEditPurchaseOrderId(null);
              }}
            />
          </DialogContent>
        </Dialog>
      )}

      {orderToDelete && (
        <PurchaseOrderDeleteConfirmation
          isOpen={isDeleteConfirmationOpen}
          onClose={() => {
            setIsDeleteConfirmationOpen(false);
            setOrderToDelete(null);
          }}
          purchaseOrder={orderToDelete}
          onConfirm={(reason) => deletePurchaseOrderMutation.mutate({ id: orderToDelete.id, reason })}
          isDeleting={deletePurchaseOrderMutation.isPending}
        />
      )}
    </div>
  );
}