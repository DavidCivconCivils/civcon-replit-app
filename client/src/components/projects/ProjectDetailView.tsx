import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Project, Supplier, ProjectPreferredSuppliers } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { 
  ArrowLeft, 
  Edit, 
  Plus, 
  Trash2, 
  Settings, 
  Building, 
  Calendar,
  MapPin,
  PoundSterling,
  FileText,
  UserCheck,
  Star,
  ToggleLeft,
  ToggleRight
} from "lucide-react";
import { format } from "date-fns";

interface ProjectDetailViewProps {
  project: Project;
  onBack: () => void;
  onEdit: (project: Project) => void;
}

export default function ProjectDetailView({ project, onBack, onEdit }: ProjectDetailViewProps) {
  const [location, setLocation] = useLocation();
  const [isPreferredSuppliersOpen, setIsPreferredSuppliersOpen] = useState(false);
  const [isAddSupplierOpen, setIsAddSupplierOpen] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Get project preferred suppliers
  const { data: preferredSuppliers = [] } = useQuery<(ProjectPreferredSuppliers & { supplier: Supplier })[]>({
    queryKey: [`/api/projects/${project.id}/preferred-suppliers`],
  });

  // Get all suppliers for the dropdown
  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
  });

  // Get purchase orders for this project
  const { data: purchaseOrders = [] } = useQuery({
    queryKey: ['/api/purchase-orders'],
    select: (data: any[]) => data.filter(po => po.project?.id === project.id),
  });

  // Get requisitions for this project
  const { data: requisitions = [] } = useQuery({
    queryKey: ['/api/requisitions'],
    select: (data: any[]) => data.filter(req => req.projectId === project.id),
  });

  // Mutations
  const addPreferredSupplierMutation = useMutation({
    mutationFn: async (data: { supplierId: number }) => {
      return await apiRequest(`/api/projects/${project.id}/preferred-suppliers`, {
        method: 'POST',
        body: data,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${project.id}/preferred-suppliers`] });
      toast({
        title: "Success",
        description: "Preferred supplier added successfully",
      });
      setIsAddSupplierOpen(false);
      setSelectedSupplierId("");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add preferred supplier",
        variant: "destructive",
      });
    },
  });

  const updatePreferredSupplierMutation = useMutation({
    mutationFn: async (data: { id: number; isEnabled: boolean }) => {
      return await apiRequest(`/api/projects/preferred-suppliers/${data.id}`, {
        method: 'PUT',
        body: { isEnabled: data.isEnabled },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${project.id}/preferred-suppliers`] });
      toast({
        title: "Success",
        description: "Preferred supplier updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update preferred supplier",
        variant: "destructive",
      });
    },
  });

  const removePreferredSupplierMutation = useMutation({
    mutationFn: async (id: number) => {
      return await apiRequest(`/api/projects/preferred-suppliers/${id}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${project.id}/preferred-suppliers`] });
      toast({
        title: "Success",
        description: "Preferred supplier removed successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to remove preferred supplier",
        variant: "destructive",
      });
    },
  });

  const handleAddSupplier = () => {
    if (!selectedSupplierId) return;
    
    addPreferredSupplierMutation.mutate({
      supplierId: parseInt(selectedSupplierId),
    });
  };

  const handleToggleSupplier = (id: number, isEnabled: boolean) => {
    updatePreferredSupplierMutation.mutate({
      id,
      isEnabled: !isEnabled,
    });
  };

  const handleRemoveSupplier = (id: number) => {
    removePreferredSupplierMutation.mutate(id);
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
        return 'bg-gray-100 text-gray-800';
    }
  };

  const totalProjectValue = purchaseOrders.reduce((sum, po) => sum + parseFloat(po.totalAmount || "0"), 0);
  const totalRequisitions = requisitions.length;
  const totalPurchaseOrders = purchaseOrders.length;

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
            <h1 className="text-2xl font-bold text-neutral-text">{project.name}</h1>
            <p className="text-sm text-neutral-textLight">Contract: {project.contractNumber}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={getStatusColor(project.status)}>
            {project.status}
          </Badge>
          <Button onClick={() => onEdit(project)}>
            <Edit className="h-4 w-4 mr-2" />
            Edit Project
          </Button>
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
            <div className="text-2xl font-bold">£{totalProjectValue.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              From {totalPurchaseOrders} purchase orders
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
              <Label className="text-sm font-medium text-neutral-textLight">Contract Number</Label>
              <p className="text-sm font-mono bg-gray-50 p-2 rounded">{project.contractNumber}</p>
            </div>
            <div>
              <Label className="text-sm font-medium text-neutral-textLight">Status</Label>
              <div className="mt-1">
                <Badge className={getStatusColor(project.status)}>
                  {project.status}
                </Badge>
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium text-neutral-textLight">Start Date</Label>
              <p className="text-sm flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                {format(new Date(project.startDate), 'PPP')}
              </p>
            </div>
            {project.endDate && (
              <div>
                <Label className="text-sm font-medium text-neutral-textLight">End Date</Label>
                <p className="text-sm flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {format(new Date(project.endDate), 'PPP')}
                </p>
              </div>
            )}
          </div>

          {project.address && (
            <div>
              <Label className="text-sm font-medium text-neutral-textLight">Address</Label>
              <p className="text-sm flex items-start gap-1">
                <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
                {project.address}
              </p>
            </div>
          )}

          {project.what3words && (
            <div>
              <Label className="text-sm font-medium text-neutral-textLight">What3Words</Label>
              <p className="text-sm font-mono bg-gray-50 p-2 rounded">{project.what3words}</p>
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
            <Dialog open={isPreferredSuppliersOpen} onOpenChange={setIsPreferredSuppliersOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <Settings className="h-4 w-4 mr-2" />
                  Manage
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Manage Preferred Suppliers</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  {/* Add New Supplier */}
                  <div className="border rounded-lg p-4">
                    <h3 className="font-medium mb-3">Add Preferred Supplier</h3>
                    <div className="flex items-center gap-2">
                      <Select value={selectedSupplierId} onValueChange={setSelectedSupplierId}>
                        <SelectTrigger className="flex-1">
                          <SelectValue placeholder="Select a supplier" />
                        </SelectTrigger>
                        <SelectContent>
                          {suppliers
                            .filter(s => !preferredSuppliers.some(ps => ps.supplier.id === s.id))
                            .map((supplier) => (
                              <SelectItem key={supplier.id} value={supplier.id.toString()}>
                                {supplier.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      <Button 
                        onClick={handleAddSupplier}
                        disabled={!selectedSupplierId || addPreferredSupplierMutation.isPending}
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        Add
                      </Button>
                    </div>
                  </div>

                  {/* Current Preferred Suppliers */}
                  <div className="space-y-2">
                    <h3 className="font-medium">Current Preferred Suppliers</h3>
                    {preferredSuppliers.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No preferred suppliers set</p>
                    ) : (
                      preferredSuppliers.map((ps) => (
                        <div key={ps.id} className="flex items-center justify-between p-3 border rounded-lg">
                          <div className="flex items-center gap-3">
                            <div>
                              <p className="font-medium">{ps.supplier.name}</p>
                              <p className="text-sm text-muted-foreground">{ps.supplier.email}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleSupplier(ps.id, ps.isEnabled)}
                              disabled={updatePreferredSupplierMutation.isPending}
                            >
                              {ps.isEnabled ? (
                                <ToggleRight className="h-4 w-4 text-green-600" />
                              ) : (
                                <ToggleLeft className="h-4 w-4 text-gray-400" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveSupplier(ps.id)}
                              disabled={removePreferredSupplierMutation.isPending}
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {preferredSuppliers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No preferred suppliers configured</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {preferredSuppliers.map((ps) => (
                <div key={ps.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div>
                    <p className="font-medium">{ps.supplier.name}</p>
                    <p className="text-sm text-muted-foreground">{ps.supplier.email}</p>
                  </div>
                  <Badge variant={ps.isEnabled ? "default" : "secondary"}>
                    {ps.isEnabled ? "Enabled" : "Disabled"}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Purchase Orders */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Recent Purchase Orders</CardTitle>
            <Button variant="outline" onClick={() => setLocation("/orders")}>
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
                      {po.supplier?.name} • {format(new Date(po.issueDate), 'PPP')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">£{parseFloat(po.totalAmount || "0").toLocaleString()}</p>
                    <Badge variant="secondary">{po.status}</Badge>
                  </div>
                </div>
              ))}
              {purchaseOrders.length > 5 && (
                <Button variant="outline" className="w-full" onClick={() => setLocation("/orders")}>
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