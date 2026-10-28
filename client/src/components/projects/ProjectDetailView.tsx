import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Project, Supplier, ProjectPreferredSuppliers } from "@shared/schema";
import { can } from "@shared/permissions";
import { getApiErrorMessage, parseDateOnly } from "@/components/requisitions/requisitionHelpers";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProjectDeliveryManager } from "./ProjectDeliveryManager";

import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import { 
  ArrowLeft, 
  Edit, 
  Building, 
  Calendar,
  MapPin,
  PoundSterling,
  FileText,
  UserCheck,
  Star,
  Check,
  X,
  Truck
} from "lucide-react";
import { format } from "date-fns";

interface ProjectDetailViewProps {
  project: Project;
  onBack: () => void;
  onEdit?: (project: Project) => void;
}

export default function ProjectDetailView({ project, onBack, onEdit }: ProjectDetailViewProps) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  
  const canEditMasterData = can(user?.role, 'editMasterData');

  // Get project preferred suppliers
  const { data: preferredSuppliers = [] } = useQuery<(ProjectPreferredSuppliers & { supplier: Supplier })[]>({
    queryKey: [`/api/projects/${project.id}/preferred-suppliers`],
  });

  // Get purchase orders for this project
  const { data: purchaseOrders = [] } = useQuery<any[], Error, any[]>({
    queryKey: ['/api/purchase-orders'],
    select: (data) => data.filter(po => po.project?.id === project.id),
  });

  // Requisition count for this project from the paginated endpoint
  const { data: totalRequisitions = 0 } = useQuery<number>({
    queryKey: ['/api/requisitions', 'project-count', project.id],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/requisitions?projectId=${project.id}&pageSize=1`);
      const data = await res.json();
      return data?.totalCount ?? 0;
    },
  });

  const updatePreferredSupplierMutation = useMutation({
    mutationFn: async (data: { id: number; isEnabled: boolean }) => {
      return await apiRequest("PUT", `/api/projects/preferred-suppliers/${data.id}`, { isEnabled: data.isEnabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${project.id}/preferred-suppliers`] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to update preferred supplier"),
        variant: "destructive",
      });
    },
  });




  const handleToggleSupplier = (id: number, isEnabled: boolean) => {
    updatePreferredSupplierMutation.mutate({
      id,
      isEnabled: !isEnabled,
    });
  };



  const bulkUpdateMutation = useMutation({
    mutationFn: async (data: { updates: { id: number; isEnabled: boolean }[] }) => {
      // Process all updates in parallel
      const promises = data.updates.map(update => 
        apiRequest("PUT", `/api/projects/preferred-suppliers/${update.id}`, { isEnabled: update.isEnabled })
      );
      return await Promise.all(promises);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${project.id}/preferred-suppliers`] });
      toast({
        title: "Success",
        description: "All suppliers updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to update suppliers"),
        variant: "destructive",
      });
    },
  });

  const handleEnableAll = () => {
    const updates = preferredSuppliers
      .filter(ps => !ps.isEnabled)
      .map(ps => ({ id: ps.id, isEnabled: true }));
    
    if (updates.length > 0) {
      bulkUpdateMutation.mutate({ updates });
    }
  };

  const handleDisableAll = () => {
    const updates = preferredSuppliers
      .filter(ps => ps.isEnabled)
      .map(ps => ({ id: ps.id, isEnabled: false }));
    
    if (updates.length > 0) {
      bulkUpdateMutation.mutate({ updates });
    }
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active':
        return 'bg-green-100 text-green-800';
      case 'completed':
        return 'bg-blue-100 text-blue-800';
      case 'on hold':
        return 'bg-yellow-100 text-yellow-800';
      case 'in progress':
        return 'bg-purple-100 text-purple-800';
      default:
        return 'bg-muted text-foreground';
    }
  };

  const activePurchaseOrders = purchaseOrders.filter(po => po.status !== 'cancelled');
  const totalProjectValue = activePurchaseOrders.reduce((sum, po) => sum + (parseFloat(po.totalAmount || "0") || 0), 0);
  const totalPurchaseOrders = purchaseOrders.length;
  const formatDay = (value: string | null | undefined) => {
    const date = parseDateOnly(value);
    return date ? format(date, 'PPP') : 'Not set';
  };
  const supplierToggleBusy = bulkUpdateMutation.isPending || updatePreferredSupplierMutation.isPending;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Projects
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-foreground">{project.name}</h1>
            <p className="text-sm text-muted-foreground">Contract: {project.contractNumber}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={getStatusColor(project.status)}>
            {project.status}
          </Badge>
          {onEdit && (
            <Button onClick={() => onEdit(project)}>
              <Edit className="h-4 w-4 mr-2" />
              Edit Project
            </Button>
          )}
        </div>
      </div>

      {/* Project Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Value</CardTitle>
            <PoundSterling className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalProjectValue)}</div>
            <p className="text-xs text-muted-foreground">
              From {activePurchaseOrders.length} purchase orders (excluding cancelled)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Requisitions</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalRequisitions}</div>
            <p className="text-xs text-muted-foreground">
              Total requisitions created
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Purchase Orders</CardTitle>
            <UserCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalPurchaseOrders}</div>
            <p className="text-xs text-muted-foreground">
              Orders processed
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Project Details */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building className="h-5 w-5" />
            Project Details
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-sm font-medium text-muted-foreground">Contract Number</Label>
              <p className="text-sm font-mono bg-muted p-2 rounded">{project.contractNumber}</p>
            </div>
            <div>
              <Label className="text-sm font-medium text-muted-foreground">Status</Label>
              <div className="mt-1">
                <Badge className={getStatusColor(project.status)}>
                  {project.status}
                </Badge>
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium text-muted-foreground">Start Date</Label>
              <p className="text-sm flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                {formatDay(project.startDate)}
              </p>
            </div>
            {project.endDate && (
              <div>
                <Label className="text-sm font-medium text-muted-foreground">End Date</Label>
                <p className="text-sm flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {formatDay(project.endDate)}
                </p>
              </div>
            )}
          </div>

          {project.address && (
            <div>
              <Label className="text-sm font-medium text-muted-foreground">Address</Label>
              <p className="text-sm flex items-start gap-1">
                <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
                {project.address}
              </p>
            </div>
          )}

          {project.what3words && (
            <div>
              <Label className="text-sm font-medium text-muted-foreground">What3Words</Label>
              <p className="text-sm font-mono bg-muted p-2 rounded">{project.what3words}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Preferred Suppliers */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Star className="h-5 w-5" />
              Preferred Suppliers
            </CardTitle>
            {canEditMasterData && (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleEnableAll} disabled={supplierToggleBusy}>
                  Enable All
                </Button>
                <Button variant="outline" size="sm" onClick={handleDisableAll} disabled={supplierToggleBusy}>
                  Disable All
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {preferredSuppliers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No preferred suppliers configured</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {preferredSuppliers.map((ps) => (
                <button
                  type="button"
                  key={ps.id}
                  role="switch"
                  aria-checked={ps.isEnabled}
                  aria-label={`${ps.supplier.name} preferred supplier`}
                  disabled={!canEditMasterData || supplierToggleBusy}
                  className={`flex items-center justify-between p-3 rounded-lg text-left transition-all duration-150 disabled:cursor-default ${
                    ps.isEnabled 
                      ? 'border-2 border-green-200 bg-green-50 hover:bg-green-100 shadow-sm' 
                      : 'border-2 border-border bg-muted hover:bg-muted opacity-60'
                  } ${supplierToggleBusy ? 'opacity-50' : ''} ${canEditMasterData ? 'cursor-pointer' : ''}`}
                  onClick={() => handleToggleSupplier(ps.id, ps.isEnabled)}
                >
                  <div className="flex-1 min-w-0">
                    <p className={`font-medium text-sm truncate ${
                      ps.isEnabled ? 'text-green-900' : 'text-muted-foreground'
                    }`}>
                      {ps.supplier.name}
                    </p>
                    <p className={`text-xs truncate ${
                      ps.isEnabled ? 'text-green-700' : 'text-muted-foreground'
                    }`}>
                      {ps.supplier.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 ml-2">
                    {ps.isEnabled ? (
                      <div className="flex items-center gap-1">
                        <Check className="h-4 w-4 text-green-600" />
                        <span className="text-xs font-medium text-green-600">Enabled</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <X className="h-4 w-4 text-muted-foreground" />
                        <span className="text-xs font-medium text-muted-foreground">Disabled</span>
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delivery Addresses */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5" />
            Delivery Addresses
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ProjectDeliveryManager projectId={project.id} />
        </CardContent>
      </Card>

      {/* Recent Purchase Orders */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Recent Purchase Orders</CardTitle>
            <Button variant="outline" onClick={() => setLocation(`/orders?projectId=${project.id}`)}>
              View All Orders
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {purchaseOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No purchase orders for this project</p>
          ) : (
            <div className="space-y-3">
              {purchaseOrders.slice(0, 5).map((po) => (
                <div key={po.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div>
                    <p className="font-medium">{po.poNumber}</p>
                    <p className="text-sm text-muted-foreground">
                      {po.supplier?.name} • {po.issueDate ? formatDay(po.issueDate) : 'Not issued'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">{formatCurrency(parseFloat(po.totalAmount || "0") || 0)}</p>
                    <Badge variant="secondary">{po.status}</Badge>
                  </div>
                </div>
              ))}
              {purchaseOrders.length > 5 && (
                <Button variant="outline" className="w-full" onClick={() => setLocation(`/orders?projectId=${project.id}`)}>
                  View {purchaseOrders.length - 5} more orders
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}