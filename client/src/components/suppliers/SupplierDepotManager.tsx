import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Edit, Trash2, MapPin, Phone, Mail, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertSupplierDepotSchema, type SupplierDepot, type InsertSupplierDepot } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface SupplierDepotManagerProps {
  supplierId: number;
  supplierName: string;
}

export function SupplierDepotManager({ supplierId, supplierName }: SupplierDepotManagerProps) {
  const [editingDepot, setEditingDepot] = useState<SupplierDepot | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [expandedDepots, setExpandedDepots] = useState<Set<number>>(new Set());
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch supplier depots
  const { data: depots = [], isLoading, error } = useQuery({
    queryKey: [`/api/suppliers/${supplierId}/depots`],
  });



  // Create depot mutation
  const createDepotMutation = useMutation({
    mutationFn: (data: InsertSupplierDepot) => 
      apiRequest('POST', `/api/suppliers/${supplierId}/depots`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/suppliers/${supplierId}/depots`] });
      setDialogOpen(false);
      toast({
        title: "Success",
        description: "Supplier depot created successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create supplier depot",
        variant: "destructive",
      });
    },
  });

  // Update depot mutation
  const updateDepotMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<InsertSupplierDepot> }) =>
      apiRequest('PUT', `/api/supplier-depots/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/suppliers/${supplierId}/depots`] });
      setDialogOpen(false);
      setEditingDepot(null);
      toast({
        title: "Success",
        description: "Supplier depot updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update supplier depot",
        variant: "destructive",
      });
    },
  });

  // Delete depot mutation
  const deleteDepotMutation = useMutation({
    mutationFn: (id: number) =>
      apiRequest('DELETE', `/api/supplier-depots/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/suppliers/${supplierId}/depots`] });
      toast({
        title: "Success",
        description: "Supplier depot deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete supplier depot",
        variant: "destructive",
      });
    },
  });

  const form = useForm<InsertSupplierDepot>({
    resolver: zodResolver(insertSupplierDepotSchema.omit({ supplierId: true })),
    defaultValues: {
      name: "",
      address: "",
      email: "",
      phone: "",
      contactPerson: "",
      isMain: false,
    },
  });

  const onSubmit = (data: Omit<InsertSupplierDepot, 'supplierId'>) => {
    const depotData = { ...data, supplierId };
    
    if (editingDepot) {
      updateDepotMutation.mutate({ id: editingDepot.id, data: depotData });
    } else {
      createDepotMutation.mutate(depotData);
    }
  };

  const handleEdit = (depot: SupplierDepot) => {
    setEditingDepot(depot);
    form.reset({
      name: depot.name,
      address: depot.address,
      email: depot.email,
      phone: depot.phone || "",
      contactPerson: depot.contactPerson || "",
      isMain: depot.isMain,
    });
    setDialogOpen(true);
  };

  const handleDelete = (depot: SupplierDepot) => {
    if (confirm(`Are you sure you want to delete ${depot.name}?`)) {
      deleteDepotMutation.mutate(depot.id);
    }
  };

  const handleOpenDialog = () => {
    setEditingDepot(null);
    form.reset({
      name: "",
      address: "",
      email: "",
      phone: "",
      contactPerson: "",
      isMain: false,
    });
    setDialogOpen(true);
  };

  const toggleDepotExpansion = (depotId: number) => {
    const newExpanded = new Set(expandedDepots);
    if (newExpanded.has(depotId)) {
      newExpanded.delete(depotId);
    } else {
      newExpanded.add(depotId);
    }
    setExpandedDepots(newExpanded);
  };

  if (isLoading) {
    return <div className="text-center py-8">Loading depots...</div>;
  }

  if (error) {
    return <div className="text-center py-8 text-red-500">Error loading depots: {error instanceof Error ? error.message : 'Unknown error'}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-medium">Supplier Depots</h3>
          <p className="text-sm text-muted-foreground">
            Add unlimited depot locations for {supplierName}. A main depot is automatically created from the supplier's contact details. Each depot can have different contact details for deliveries and collections.
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={handleOpenDialog} className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Add Depot
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {editingDepot ? "Edit Depot" : "Add New Depot"}
              </DialogTitle>
            </DialogHeader>
            
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Depot Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., North Branch, Warehouse 2, Secondary Depot" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Address</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Full depot address" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="contactPerson"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Contact Person</FormLabel>
                      <FormControl>
                        <Input placeholder="Contact person name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="depot@example.com" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Phone</FormLabel>
                        <FormControl>
                          <Input placeholder="Phone number" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="isMain"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>Main Depot</FormLabel>
                        <p className="text-xs text-muted-foreground">
                          Mark this as the primary depot location
                        </p>
                      </div>
                    </FormItem>
                  )}
                />

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createDepotMutation.isPending || updateDepotMutation.isPending}
                  >
                    {editingDepot ? "Update" : "Create"}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      {depots.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-8">
            <MapPin className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">Loading depots...</h3>
            <p className="text-muted-foreground text-center mb-4">
              Every supplier automatically gets a main depot created from their contact details. Additional depots can be added for different locations with custom names.
            </p>
            <Button onClick={handleOpenDialog}>Add First Depot</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {depots.map((depot: SupplierDepot) => (
            <Card key={depot.id} className="relative">
              <Collapsible 
                open={expandedDepots.has(depot.id)} 
                onOpenChange={() => toggleDepotExpansion(depot.id)}
              >
                <CardHeader className="pb-4">
                  <div className="flex items-center justify-between">
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" className="flex items-center gap-2 p-0 h-auto hover:bg-transparent">
                        <div className="flex items-center gap-2">
                          {expandedDepots.has(depot.id) ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                          <MapPin className="h-5 w-5" />
                          <CardTitle className="text-lg">{depot.name}</CardTitle>
                          {depot.isMain && (
                            <Badge variant="secondary">Main</Badge>
                          )}
                        </div>
                      </Button>
                    </CollapsibleTrigger>
                    
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEdit(depot)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDelete(depot)}
                        disabled={deleteDepotMutation.isPending}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                
                <CollapsibleContent>
                  <CardContent className="space-y-6">
                    {/* Depot Information */}
                    <div className="space-y-2 text-sm">
                      <h5 className="font-medium text-base">Depot Information</h5>
                      <div className="flex items-start gap-2">
                        <MapPin className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                        <span>{depot.address}</span>
                      </div>
                      
                      {depot.contactPerson && (
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span>{depot.contactPerson}</span>
                        </div>
                      )}
                      
                      <div className="flex items-center gap-2">
                        <Mail className="h-4 w-4 text-muted-foreground" />
                        <span>{depot.email}</span>
                      </div>
                      
                      {depot.phone && (
                        <div className="flex items-center gap-2">
                          <Phone className="h-4 w-4 text-muted-foreground" />
                          <span>{depot.phone}</span>
                        </div>
                      )}
                    </div>

                    {/* Delivery Addresses Section */}
                    <div className="border-t pt-4">
                      <DeliveryAddressManager 
                        depotId={depot.id} 
                        depotName={depot.name} 
                      />
                    </div>
                  </CardContent>
                </CollapsibleContent>
              </Collapsible>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}