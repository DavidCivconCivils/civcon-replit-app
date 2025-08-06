
import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { Requisition, Project, Supplier } from "@shared/schema";
import RequisitionForm from "@/components/requisitions/RequisitionForm";
import RequisitionPreview from "@/components/requisitions/RequisitionPreview";
import RequisitionApprovalDialog from "@/components/requisitions/RequisitionApprovalDialog";
import RequisitionEdit from "@/components/requisitions/RequisitionEdit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, ResponsiveTableActions, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate, getStatusColor } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";
import { PerformanceBadge } from "@/components/ui/performance-badge";
import { calculateOrderPerformance } from "@/lib/orderPerformance";
import { Plus, Search, Eye, Edit, Printer, FileText, Mail, XCircle, CheckCircle, ArrowLeft, Filter, TrendingUp, Clock, DollarSign, FileIcon } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

export default function Requisitions() {
  const [location, setLocation] = useLocation();
  const [showForm, setShowForm] = useState(false);
  const [activeTab, setActiveTab] = useState("pending");
  const [searchTerm, setSearchTerm] = useState("");
  
  // Add auto-refresh with reduced frequency for better performance
  useAutoRefresh({ 
    queryKey: '/api/requisitions', 
    interval: 60000 // Reduced to 60 seconds
  });
  useAutoRefresh({ 
    queryKey: '/api/projects', 
    interval: 2 * 60 * 1000 // Reduced to 2 minutes
  });
  useAutoRefresh({ 
    queryKey: '/api/suppliers', 
    interval: 2 * 60 * 1000 // Reduced to 2 minutes
  });
  const [selectedRequisition, setSelectedRequisition] = useState<number | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [requisitionToCancel, setRequisitionToCancel] = useState<Requisition | null>(null);
  const [requisitionToApprove, setRequisitionToApprove] = useState<number | null>(null);
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [editingRequisition, setEditingRequisition] = useState<number | null>(null);
  const { toast } = useToast();
  const { user } = useAuth();

  // Check URL params
  useEffect(() => {
    const searchParams = new URLSearchParams(location.split('?')[1]);
    
    // Check if we should show the form
    if (searchParams.has('new') && searchParams.get('new') === 'true') {
      setShowForm(true);
      // Clear the query parameter
      setLocation('/requisitions', { replace: true });
    }
    
    // Check if a status filter is specified
    if (searchParams.has('status')) {
      const status = searchParams.get('status');
      if (status === 'pending' || status === 'approved' || status === 'rejected' || status === 'all') {
        setActiveTab(status);
      }
    }
    
    // Check if a project filter is specified
    if (searchParams.has('projectId')) {
      setProjectFilter(searchParams.get('projectId'));
    } else {
      setProjectFilter(null);
    }
  }, [location, setLocation]);

  // Fetch requisitions with optimized caching
  const { data: requisitions, isLoading } = useQuery<Requisition[]>({
    queryKey: ['/api/requisitions'],
    staleTime: 2 * 60 * 1000, // 2 minutes cache
    gcTime: 5 * 60 * 1000, // 5 minutes in memory
  });
  
  // Fetch projects data
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  // Fetch suppliers data
  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
  });

  // Mutation for cancelling requisitions
  const cancelRequisitionMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("PUT", `/api/requisitions/${id}/status`, { status: "cancelled" });
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Requisition cancelled",
        description: "The requisition has been successfully cancelled.",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      setShowCancelDialog(false);
      setRequisitionToCancel(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error cancelling requisition",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  // Fetch requisition details for preview
  const { data: requisitionDetails, isLoading: isLoadingDetails } = useQuery<any>({
    queryKey: ['/api/requisitions', selectedRequisition],
    queryFn: async () => {
      if (!selectedRequisition) return null;
      console.log("Fetching details for requisition ID:", selectedRequisition);
      
      // Fetch requisition data and items in parallel using apiRequest
      const [requisitionResponse, itemsResponse] = await Promise.all([
        apiRequest('GET', `/api/requisitions/${selectedRequisition}`),
        apiRequest('GET', `/api/requisitions/${selectedRequisition}/items`)
      ]);
      
      const requisitionData = await requisitionResponse.json();
      const itemsData = await itemsResponse.json();
      
      // Combine requisition data with items
      const combined = {
        ...requisitionData,
        items: itemsData
      };
      
      console.log("Received combined requisition data with items:", combined);
      return combined;
    },
    enabled: selectedRequisition !== null
  });

  // Filter and sort requisitions
  const filteredRequisitions = requisitions?.filter(req => {
    // Filter by project if specified
    if (projectFilter && req.projectId !== parseInt(projectFilter)) {
      return false;
    }
    
    // Filter by status tab
    if (activeTab !== "all") {
      // Special handling for each tab to ensure correct filtering (case insensitive)
      if (activeTab === "pending" && req.status.toLowerCase() !== "pending") {
        return false;
      } else if (activeTab === "approved" && req.status.toLowerCase() !== "approved") {
        return false;
      } else if (activeTab === "rejected" && req.status.toLowerCase() !== "rejected") {
        return false;
      }
    }
    
    // Filter by search term
    if (searchTerm && !req.requisitionNumber.toLowerCase().includes(searchTerm.toLowerCase())) {
      return false;
    }
    
    return true;
  }).sort((a, b) => {
    // Sort by date (newest first)
    return new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime();
  });

  const handleShowForm = () => {
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
  };

  const handlePreviewRequisition = (id: number) => {
    setSelectedRequisition(id);
    setIsPreviewOpen(true);
  };

  const handleClosePreview = () => {
    setIsPreviewOpen(false);
    setSelectedRequisition(null);
  };

  // Email requisition mutation
  const emailRequisitionMutation = useMutation({
    mutationFn: async (requisitionId: number) => {
      const res = await apiRequest("POST", `/api/requisitions/${requisitionId}/email`);
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Email queued",
        description: "The requisition has been queued for sending to finance.",
        variant: "default"
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to queue email",
        description: error.message || "There was an error queuing the email. Please try again.",
        variant: "destructive"
      });
    }
  });

  const handleExportPdf = async () => {
    if (!selectedRequisition) return;
    
    try {
      // Call the PDF export endpoint and trigger a download using apiRequest
      const response = await apiRequest('GET', `/api/requisitions/${selectedRequisition}/pdf`);
      const blob = await response.blob();
      
      // Create a download link for the blob
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = `requisition-${selectedRequisition}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      
      toast({
        title: "PDF exported",
        description: "The requisition PDF has been downloaded.",
      });
    } catch (error) {
      console.error('PDF export error:', error);
      toast({
        title: "PDF Generation Failed",
        description: error instanceof Error ? error.message : "Unknown error occurred",
        variant: "destructive"
      });
    }
  };
  
  const handleEmailRequisition = () => {
    if (selectedRequisition) {
      emailRequisitionMutation.mutate(selectedRequisition);
    }
  };
  
  const handleEditRequisition = (id: number) => {
    // Here you would typically load the requisition and populate a form
    // For now, just show the form as if creating a new requisition
    setShowForm(true);
    // In a full implementation, you'd set the form data to match the existing requisition
  };
  
  const handleApproveRequisition = (id: number) => {
    setRequisitionToApprove(id);
    setShowApprovalDialog(true);
  };
  
  const handleCloseApprovalDialog = () => {
    setShowApprovalDialog(false);
    setRequisitionToApprove(null);
  };

  // Get the filtered project details if filtering by project
  const filteredProject = projectFilter ? projects.find(p => p.id === parseInt(projectFilter)) : null;
  
  // Count outstanding (pending) requisitions for the current filter
  const outstandingCount = filteredRequisitions?.filter(req => req.status.toLowerCase() === "pending").length || 0;

  // Calculate stats for the current filter
  const totalValue = filteredRequisitions?.reduce((sum, req) => sum + parseFloat(req.totalAmount.toString()), 0) || 0;
  const approvedCount = filteredRequisitions?.filter(req => req.status.toLowerCase() === "approved").length || 0;
  const rejectedCount = filteredRequisitions?.filter(req => req.status.toLowerCase() === "rejected").length || 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50/30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        {/* Enhanced Header Section */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            {filteredProject && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation('/requisitions')}
                className="flex items-center text-blue-600 hover:text-blue-700 mb-2"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                All Requisitions
              </Button>
            )}
            <div>
              <h1 className="text-3xl font-bold text-gray-900 tracking-tight">
                {filteredProject ? `${filteredProject.name}` : 'Purchase Requisitions'}
              </h1>
              <p className="text-gray-600 mt-1">
                {filteredProject 
                  ? `${outstandingCount} outstanding requisition${outstandingCount !== 1 ? 's' : ''}`
                  : 'Manage and track your purchase requisitions'
                }
              </p>
            </div>
          </div>

          <Button 
            onClick={handleShowForm} 
            size="lg"
            className="bg-blue-600 hover:bg-blue-700 shadow-lg hover:shadow-xl transition-all duration-200 px-8"
          >
            <Plus className="mr-2 h-5 w-5" />
            New Requisition
          </Button>
        </div>

        {showForm ? (
          <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
            <RequisitionForm onSuccess={handleCloseForm} />
          </div>
        ) : (
          <>
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <Card className="border-0 shadow-md hover:shadow-lg transition-shadow duration-200 bg-gradient-to-br from-blue-50 to-blue-100/50">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-blue-600">Pending</p>
                      <p className="text-2xl font-bold text-gray-900">{outstandingCount}</p>
                    </div>
                    <div className="p-3 bg-blue-100 rounded-full">
                      <Clock className="h-6 w-6 text-blue-600" />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-md hover:shadow-lg transition-shadow duration-200 bg-gradient-to-br from-green-50 to-green-100/50">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-green-600">Approved</p>
                      <p className="text-2xl font-bold text-gray-900">{approvedCount}</p>
                    </div>
                    <div className="p-3 bg-green-100 rounded-full">
                      <CheckCircle className="h-6 w-6 text-green-600" />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-md hover:shadow-lg transition-shadow duration-200 bg-gradient-to-br from-red-50 to-red-100/50">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-red-600">Rejected</p>
                      <p className="text-2xl font-bold text-gray-900">{rejectedCount}</p>
                    </div>
                    <div className="p-3 bg-red-100 rounded-full">
                      <XCircle className="h-6 w-6 text-red-600" />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-md hover:shadow-lg transition-shadow duration-200 bg-gradient-to-br from-purple-50 to-purple-100/50">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-purple-600">Total Value</p>
                      <p className="text-2xl font-bold text-gray-900">{formatCurrency(totalValue)}</p>
                    </div>
                    <div className="p-3 bg-purple-100 rounded-full">
                      <DollarSign className="h-6 w-6 text-purple-600" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Enhanced Tabs Section */}
            <Card className="border-0 shadow-lg bg-white">
              <CardContent className="p-0">
                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                  <div className="border-b border-gray-200 bg-gray-50/50 p-6 rounded-t-lg">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <TabsList className="bg-white shadow-sm border border-gray-200 h-11">
                        <TabsTrigger value="all" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white px-6">
                          All Requisitions
                        </TabsTrigger>
                        <TabsTrigger value="pending" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white px-6">
                          Sent for Approval
                        </TabsTrigger>
                        <TabsTrigger value="approved" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white px-6">
                          Approved
                        </TabsTrigger>
                        <TabsTrigger value="rejected" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white px-6">
                          Rejected
                        </TabsTrigger>
                      </TabsList>
                      
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                          <Input 
                            placeholder="Search requisitions..." 
                            className="pl-10 w-64 bg-white border-gray-300 focus:border-blue-500 focus:ring-blue-500/20"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                        </div>
                        <Button variant="outline" size="icon" className="border-gray-300 hover:bg-gray-50">
                          <Filter className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  <TabsContent value={activeTab} className="p-0 mt-0">
                    <div className="p-6">
                      {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-16">
                          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-r-transparent"></div>
                          <p className="mt-4 text-gray-600">Loading requisitions...</p>
                        </div>
                      ) : filteredRequisitions && filteredRequisitions.length > 0 ? (
                        <>
                          {/* Desktop Table */}
                          <div className="hidden lg:block">
                            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                              <ResponsiveTable>
                                <ResponsiveTableHeader>
                                  <ResponsiveTableRow className="bg-gray-50/50 hover:bg-gray-50">
                                    <ResponsiveTableHeaderCell essential className="font-semibold text-gray-700">Requisition #</ResponsiveTableHeaderCell>
                                    <ResponsiveTableHeaderCell essential className="font-semibold text-gray-700">Project</ResponsiveTableHeaderCell>
                                    <ResponsiveTableHeaderCell hideOnMobile className="font-semibold text-gray-700">Supplier</ResponsiveTableHeaderCell>
                                    <ResponsiveTableHeaderCell hideOnMobile className="font-semibold text-gray-700">Date</ResponsiveTableHeaderCell>
                                    <ResponsiveTableHeaderCell essential className="font-semibold text-gray-700">Total</ResponsiveTableHeaderCell>
                                    <ResponsiveTableHeaderCell essential className="font-semibold text-gray-700">Status</ResponsiveTableHeaderCell>
                                    <ResponsiveTableHeaderCell hideOnTablet className="font-semibold text-gray-700">Performance</ResponsiveTableHeaderCell>
                                    <ResponsiveTableHeaderCell essential className="text-right min-w-[140px] action-column-fixed font-semibold text-gray-700">Actions</ResponsiveTableHeaderCell>
                                  </ResponsiveTableRow>
                                </ResponsiveTableHeader>
                                <ResponsiveTableBody>
                                  {filteredRequisitions.map((req) => {
                                    const { bg, text } = getStatusColor(req.status);
                                    const performance = req.createdAt && req.deliveryDate ? calculateOrderPerformance(req.createdAt, req.deliveryDate) : null;
                                    return (
                                      <ResponsiveTableRow key={req.id} className="hover:bg-gray-50/50 border-b border-gray-100">
                                        <ResponsiveTableCell essential className="font-medium font-mono text-gray-900">{req.requisitionNumber}</ResponsiveTableCell>
                                        <ResponsiveTableCell essential className="text-gray-700">{projects.find(p => p.id === req.projectId)?.name || `Project ${req.projectId}`}</ResponsiveTableCell>
                                        <ResponsiveTableCell hideOnMobile className="text-gray-600">{suppliers.find(s => s.id === req.supplierId)?.name || `Supplier ${req.supplierId}`}</ResponsiveTableCell>
                                        <ResponsiveTableCell hideOnMobile className="text-gray-600">{formatDate(req.requestDate)}</ResponsiveTableCell>
                                        <ResponsiveTableCell essential className="font-semibold text-gray-900">{formatCurrency(parseFloat(req.totalAmount.toString()))}</ResponsiveTableCell>
                                        <ResponsiveTableCell essential>
                                          <StatusBadge status={req.status} variant="compact" />
                                        </ResponsiveTableCell>
                                        <ResponsiveTableCell hideOnTablet>
                                          {performance ? (
                                            <PerformanceBadge performance={performance} />
                                          ) : (
                                            <span className="text-xs text-gray-400">N/A</span>
                                          )}
                                        </ResponsiveTableCell>
                                        <ResponsiveTableCell essential className="text-right action-column-fixed">
                                          <ResponsiveTableActions>
                                        <Button 
                                          variant="ghost" 
                                          size="icon" 
                                          className="h-9 w-9 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                          onClick={() => handlePreviewRequisition(req.id)}
                                        >
                                          <Eye size={16} />
                                        </Button>
                                        {/* Only allow creators or admin/finance to edit pending requisitions */}
                                        {req.status === "pending" && (
                                          req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin"
                                        ) && (
                                          <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-9 w-9 text-gray-600 hover:text-gray-700 hover:bg-gray-50"
                                            onClick={() => handleEditRequisition(req.id)}
                                          >
                                            <Edit size={16} />
                                          </Button>
                                        )}
                                        {/* Allow creator or finance/admin to email the requisition */}
                                        {(req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin") && (
                                          <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-9 w-9 text-purple-600 hover:text-purple-700 hover:bg-purple-50"
                                            onClick={() => {
                                              setSelectedRequisition(req.id);
                                              emailRequisitionMutation.mutate(req.id);
                                            }}
                                          >
                                            <Mail size={16} />
                                          </Button>
                                        )}
                                        {/* Only allow creators or admin/finance to cancel pending requisitions */}
                                        {req.status === "pending" && (
                                          req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin"
                                        ) && (
                                          <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-9 w-9 text-red-600 hover:text-red-700 hover:bg-red-50"
                                            onClick={() => {
                                              setRequisitionToCancel(req);
                                              setShowCancelDialog(true);
                                            }}
                                          >
                                            <XCircle size={16} />
                                          </Button>
                                        )}
                                        {req.status === "pending" && (user?.role === "finance" || user?.role === "admin") && (
                                          <>
                                            <Button 
                                              variant="ghost" 
                                              size="icon" 
                                              className="h-9 w-9 text-green-600 hover:text-green-700 hover:bg-green-50"
                                              onClick={() => handleApproveRequisition(req.id)}
                                            >
                                              <CheckCircle size={16} />
                                            </Button>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-9 w-9 text-gray-600 hover:text-gray-700 hover:bg-gray-50"
                                              onClick={() => setEditingRequisition(req.id)}
                                            >
                                              <Edit size={16} />
                                            </Button>
                                          </>
                                            )}
                                          </ResponsiveTableActions>
                                        </ResponsiveTableCell>
                                      </ResponsiveTableRow>
                                    );
                                  })}
                                </ResponsiveTableBody>
                              </ResponsiveTable>
                            </div>
                          </div>

                          {/* Enhanced Mobile Card View */}
                          <div className="lg:hidden space-y-4">
                            {filteredRequisitions.map((req) => {
                              const performance = req.createdAt && req.deliveryDate ? calculateOrderPerformance(req.createdAt, req.deliveryDate) : null;
                              return (
                                <Card key={req.id} className="border-0 shadow-md hover:shadow-lg transition-all duration-200 bg-white">
                                  <CardContent 
                                    className="p-5 cursor-pointer" 
                                    onClick={() => handlePreviewRequisition(req.id)}
                                  >
                                    <div className="space-y-4">
                                      <div className="flex justify-between items-start">
                                        <div className="space-y-1">
                                          <div className="flex items-center gap-2">
                                            <FileIcon className="h-4 w-4 text-gray-400" />
                                            <p className="font-medium font-mono text-gray-900">{req.requisitionNumber}</p>
                                          </div>
                                          <p className="text-sm text-gray-600">
                                            {projects.find(p => p.id === req.projectId)?.name || `Project ${req.projectId}`}
                                          </p>
                                        </div>
                                        <StatusBadge status={req.status} variant="compact" />
                                      </div>
                                      
                                      <div className="grid grid-cols-2 gap-4">
                                        <div>
                                          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Supplier</p>
                                          <p className="text-sm text-gray-900 truncate">{suppliers.find(s => s.id === req.supplierId)?.name || 'Unknown'}</p>
                                        </div>
                                        <div>
                                          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Total</p>
                                          <p className="text-sm font-semibold text-gray-900">{formatCurrency(parseFloat(req.totalAmount.toString()))}</p>
                                        </div>
                                        <div>
                                          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Date</p>
                                          <p className="text-sm text-gray-900">{formatDate(req.requestDate)}</p>
                                        </div>
                                        {performance && (
                                          <div>
                                            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Performance</p>
                                            <PerformanceBadge performance={performance} />
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex justify-end border-t border-gray-100 pt-3">
                                        <ResponsiveTableActions>
                                          <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handlePreviewRequisition(req.id);
                                            }}
                                          >
                                            <Eye className="h-4 w-4 mr-1" />
                                            View
                                          </Button>
                                          {req.status === "pending" && (
                                            req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin"
                                          ) && (
                                            <Button 
                                              variant="ghost" 
                                              size="sm" 
                                              className="text-gray-600 hover:text-gray-700 hover:bg-gray-50"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleEditRequisition(req.id);
                                              }}
                                            >
                                              <Edit className="h-4 w-4 mr-1" />
                                              Edit
                                            </Button>
                                          )}
                                          {(req.requestedById === user?.id || user?.role === "finance" || user?.role === "admin") && (
                                            <Button 
                                              variant="ghost" 
                                              size="sm" 
                                              className="text-purple-600 hover:text-purple-700 hover:bg-purple-50"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedRequisition(req.id);
                                                emailRequisitionMutation.mutate(req.id);
                                              }}
                                            >
                                              <Mail className="h-4 w-4 mr-1" />
                                              Email
                                            </Button>
                                          )}
                                        </ResponsiveTableActions>
                                      </div>
                                    </div>
                                  </CardContent>
                                </Card>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <div className="text-center py-16">
                          <div className="mx-auto w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                            <FileText className="h-12 w-12 text-gray-400" />
                          </div>
                          <h3 className="text-lg font-semibold text-gray-900 mb-2">No Requisitions Found</h3>
                          <p className="text-gray-600 mb-6 max-w-md mx-auto">
                            {searchTerm || activeTab !== "all"
                              ? "Try adjusting your filters or search terms to find what you're looking for."
                              : "Get started by creating your first requisition to begin the procurement process."}
                          </p>
                          <Button onClick={handleShowForm} size="lg" className="bg-blue-600 hover:bg-blue-700">
                            <Plus className="mr-2 h-5 w-5" />
                            Create Your First Requisition
                          </Button>
                        </div>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </>
        )}

        {/* Requisition Preview Dialog */}
        <Dialog open={isPreviewOpen} onOpenChange={handleClosePreview}>
          <DialogContent className="sm:max-w-[900px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl font-semibold">Requisition Preview</DialogTitle>
            </DialogHeader>
            {isLoadingDetails ? (
              <div className="flex flex-col items-center justify-center py-12">
                <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-r-transparent"></div>
                <p className="mt-4 text-gray-600">Loading details...</p>
              </div>
            ) : requisitionDetails ? (
              <RequisitionPreview 
                requisition={requisitionDetails} 
                onExportPdf={handleExportPdf}
                onEmail={handleEmailRequisition}
              />
            ) : (
              <div className="text-center py-8">
                <p className="text-gray-600">Could not load requisition details.</p>
              </div>
            )}
          </DialogContent>
        </Dialog>
        
        {/* Cancel Requisition Dialog */}
        <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cancel Requisition</DialogTitle>
              <DialogDescription>
                Are you sure you want to cancel this requisition? This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            
            {requisitionToCancel && (
              <div className="py-4">
                <p className="text-sm font-semibold">Requisition Details:</p>
                <div className="mt-2 space-y-1 text-sm">
                  <p>Requisition #: <span className="font-mono">{requisitionToCancel.requisitionNumber}</span></p>
                  <p>Project: {projects.find(p => p.id === requisitionToCancel.projectId)?.name || `Project ${requisitionToCancel.projectId}`}</p>
                  <p>Supplier: {suppliers.find(s => s.id === requisitionToCancel.supplierId)?.name || `Supplier ${requisitionToCancel.supplierId}`}</p>
                  <p>Total: {formatCurrency(parseFloat(requisitionToCancel.totalAmount.toString()))}</p>
                </div>
              </div>
            )}
            
            <DialogFooter className="gap-2 sm:gap-0">
              <Button 
                variant="outline" 
                onClick={() => {
                  setShowCancelDialog(false);
                  setRequisitionToCancel(null);
                }}
              >
                No, Keep it
              </Button>
              <Button 
                variant="destructive" 
                onClick={() => requisitionToCancel && cancelRequisitionMutation.mutate(requisitionToCancel.id)}
                disabled={cancelRequisitionMutation.isPending}
              >
                {cancelRequisitionMutation.isPending ? (
                  <span className="flex items-center">
                    <span className="animate-spin mr-2 h-4 w-4 border-2 border-b-transparent rounded-full"></span>
                    Cancelling...
                  </span>
                ) : (
                  "Yes, Cancel Requisition"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        
        {/* Approval Dialog */}
        <RequisitionApprovalDialog 
          isOpen={showApprovalDialog} 
          onClose={handleCloseApprovalDialog} 
          requisitionId={requisitionToApprove} 
        />

        {/* Requisition Edit Dialog */}
        <Dialog open={!!editingRequisition} onOpenChange={() => setEditingRequisition(null)}>
          <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
            {editingRequisition && (
              <RequisitionEdit 
                requisitionId={editingRequisition} 
                onClose={() => setEditingRequisition(null)} 
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
