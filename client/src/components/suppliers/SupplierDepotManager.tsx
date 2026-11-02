import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Edit, Trash2, MapPin, Phone, Mail, User, MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertSupplierDepotSchema, type SupplierDepot, type InsertSupplierDepot } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, formatApiError } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";

interface SupplierDepotManagerProps {
  supplierId: number;
  supplierName: string;
}

export function SupplierDepotManager({ supplierId, supplierName }: SupplierDepotManagerProps) {
  const [editingDepot, setEditingDepot] = useState<SupplierDepot | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { can } = usePermissions();
  const canEdit = can("suppliers.manage_depots");
  const canDelete = can("suppliers.manage_depots");

  // Fetch supplier depots
  const { data: depots = [], isLoading, error } = useQuery<SupplierDepot[]>({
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
        description: formatApiError(error, "Failed to create supplier depot"),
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
        description: formatApiError(error, "Failed to update supplier depot"),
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
        description: formatApiError(error, "Failed to delete supplier depot"),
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

  const additionalBranches = depots.filter(depot => !depot.isMain);

  if (isLoading) {
    return <div className="text-center py-8">Loading branches...</div>;
  }

  if (error) {
    return <div className="text-center py-8 text-red-500">Error loading branches: {error instanceof Error ? error.message : 'Unknown error'}</div>;
  }

  return (
    <div className="space-y-4">
      {/* Header with Add Branch button */}
      <section className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-foreground uppercase tracking-wide">
          Additional Branches
        </h4>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          {canEdit && (
            <DialogTrigger asChild>
              <Button 
                onClick={handleOpenDialog} 
                variant="outline"
                size="sm"
                className="h-9 px-3 flex items-center gap-2"
                data-testid="button-add-branch"
              >
                <Plus className="h-4 w-4" />
                Add Branch
              </Button>
            </DialogTrigger>
          )}
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {editingDepot ? "Edit Branch" : "Add New Branch"}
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
                        <Input placeholder="Contact person name" {...field} value={field.value || ''} />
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
                          <Input placeholder="Phone number" {...field} value={field.value || ''} />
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
      </section>

      {additionalBranches.length === 0 ? (
        <div className="text-center py-6 text-sm text-muted-foreground">
          No additional branches.
        </div>
      ) : (
        <TooltipProvider>
          <div className="grid gap-3 md:grid-cols-2">
            {additionalBranches.map((depot) => (
              <article 
                key={depot.id} 
                className="bg-card border border-border rounded-[14px] p-4"
                data-testid={`branch-card-${depot.id}`}
              >
                {/* Header: title */}
                <div className="flex items-baseline gap-2 flex-wrap mb-3">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <h3 className="text-base font-semibold text-foreground line-clamp-2 leading-5 break-words">
                        {depot.name}
                      </h3>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-xs">{depot.name}</p>
                    </TooltipContent>
                  </Tooltip>
                </div>

                {/* Actions - horizontal on this compact card */}
                {(canEdit || canDelete) && (
                <div 
                  className="flex gap-2 mb-3" 
                  role="toolbar" 
                  aria-label="Branch actions"
                >
                  {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEdit(depot)}
                    className="h-8 px-3"
                    aria-label={`Edit ${depot.name}`}
                    data-testid={`button-edit-branch-${depot.id}`}
                  >
                    <Edit className="h-3.5 w-3.5 mr-1.5" />
                    Edit
                  </Button>
                  )}
                  {canDelete && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDelete(depot)}
                    disabled={deleteDepotMutation.isPending}
                    className="h-8 px-3 border-red-200 text-red-600 hover:bg-red-50"
                    aria-label={`Delete ${depot.name}`}
                    data-testid={`button-delete-branch-${depot.id}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                    Delete
                  </Button>
                  )}
                </div>
                )}

                {/* Details: definition list with icon rows */}
                <dl className="grid gap-2.5">
                  {/* Address */}
                  <div className="grid grid-cols-[22px_1fr] gap-2 items-start">
                    <dt className="text-center">
                      <MapPin className="h-[22px] w-[22px] text-muted-foreground inline-block" aria-hidden="true" />
                    </dt>
                    <dd className="text-sm text-foreground break-words leading-5">{depot.address}</dd>
                  </div>

                  {/* Contact Person */}
                  {depot.contactPerson && (
                    <div className="grid grid-cols-[22px_1fr] gap-2 items-start">
                      <dt className="text-center">
                        <User className="h-[22px] w-[22px] text-muted-foreground inline-block" aria-hidden="true" />
                      </dt>
                      <dd className="text-sm text-foreground break-words leading-5">{depot.contactPerson}</dd>
                    </div>
                  )}

                  {/* Email */}
                  <div className="grid grid-cols-[22px_1fr] gap-2 items-start">
                    <dt className="text-center">
                      <Mail className="h-[22px] w-[22px] text-muted-foreground inline-block" aria-hidden="true" />
                    </dt>
                    <dd className="text-sm text-foreground break-words leading-5">
                      <a 
                        href={`mailto:${depot.email}`} 
                        className="text-blue-600 hover:underline focus:underline no-underline"
                      >
                        {depot.email}
                      </a>
                    </dd>
                  </div>

                  {/* Phone */}
                  {depot.phone && (
                    <div className="grid grid-cols-[22px_1fr] gap-2 items-start">
                      <dt className="text-center">
                        <Phone className="h-[22px] w-[22px] text-muted-foreground inline-block" aria-hidden="true" />
                      </dt>
                      <dd className="text-sm text-foreground break-words leading-5">
                        <a 
                          href={`tel:${depot.phone}`} 
                          className="hover:text-blue-600 focus:text-blue-600"
                        >
                          {depot.phone}
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
              </article>
            ))}
          </div>
        </TooltipProvider>
      )}
    </div>
  );
}