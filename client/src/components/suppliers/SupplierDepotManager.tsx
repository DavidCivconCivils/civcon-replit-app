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
import { apiRequest } from "@/lib/queryClient";

interface SupplierDepotManagerProps {
  supplierId: number;
  supplierName: string;
}

export function SupplierDepotManager({ supplierId, supplierName }: SupplierDepotManagerProps) {
  const [editingDepot, setEditingDepot] = useState<SupplierDepot | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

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

  if (isLoading) {
    return <div className="text-center py-8">Loading depots...</div>;
  }

  if (error) {
    return <div className="text-center py-8 text-red-500">Error loading depots: {error instanceof Error ? error.message : 'Unknown error'}</div>;
  }

  return (
    <div className="space-y-4">
      {/* Header: intro text on left, button on right (desktop), stacked (mobile) */}
      <section className="sm:grid sm:grid-cols-[1fr_auto] sm:items-start sm:gap-4">
        <div className="max-w-[65ch] mb-2 sm:mb-0">
          <h2 className="text-lg font-semibold mb-1">Supplier Depots</h2>
          <p className="text-sm text-gray-600">
            Add unlimited depot locations for {supplierName}. A main depot is automatically created from the supplier's contact details. Each depot can have different contact details for deliveries and collections.
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button 
              onClick={handleOpenDialog} 
              className="w-full sm:w-auto h-11 rounded-xl px-4 flex items-center justify-center gap-2"
              data-testid="button-add-depot"
            >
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

      {depots.length === 0 ? (
        <Card className="border border-gray-200 rounded-[14px]">
          <CardContent className="flex flex-col items-center justify-center py-8">
            <MapPin className="h-12 w-12 text-gray-400 mb-4" />
            <h3 className="text-lg font-medium mb-2">No depots yet</h3>
            <p className="text-gray-600 text-center text-sm mb-4">
              Every supplier automatically gets a main depot created from their contact details. Additional depots can be added for different locations with custom names.
            </p>
            <Button onClick={handleOpenDialog} className="h-11 rounded-xl">
              Add First Depot
            </Button>
          </CardContent>
        </Card>
      ) : (
        <TooltipProvider>
          <div className="grid gap-3 md:grid-cols-2">
            {depots.map((depot) => (
              <article 
                key={depot.id} 
                className="bg-white border border-gray-200 rounded-[14px] p-4"
                data-testid={`depot-card-${depot.id}`}
              >
                {/* Header: title + badge + actions */}
                <div className="flex justify-between items-start gap-3 mb-2">
                  {/* Title with badge */}
                  <div className="flex items-baseline gap-2 flex-1 min-w-0">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <h3 className="text-base font-semibold text-gray-900 line-clamp-2 leading-5 break-words">
                          {depot.name}
                        </h3>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="max-w-xs">{depot.name}</p>
                      </TooltipContent>
                    </Tooltip>
                    {depot.isMain && (
                      <Badge variant="secondary" className="flex-shrink-0 text-xs h-5">
                        Main
                      </Badge>
                    )}
                  </div>

                  {/* Actions - wrap properly on narrow screens */}
                  <div 
                    className="depot-actions" 
                    role="toolbar" 
                    aria-label="Depot actions"
                  >
                    <Button
                      variant="outline"
                      onClick={() => handleEdit(depot)}
                      className="h-10 min-w-[40px] rounded-[10px] border-gray-200 px-3"
                      aria-label={`Edit ${depot.name}`}
                      data-testid={`button-edit-depot-${depot.id}`}
                    >
                      <Edit className="h-4 w-4 sm:mr-2" />
                      <span className="hidden sm:inline">Edit</span>
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleDelete(depot)}
                      disabled={deleteDepotMutation.isPending}
                      className="h-10 min-w-[40px] rounded-[10px] border-red-200 bg-red-50 text-red-700 hover:bg-red-100 px-3"
                      aria-label={`Delete ${depot.name}`}
                      data-testid={`button-delete-depot-${depot.id}`}
                    >
                      <Trash2 className="h-4 w-4 sm:mr-2" />
                      <span className="hidden sm:inline">Delete</span>
                    </Button>
                  </div>
                </div>

                {/* Details: definition list with icon rows */}
                <dl className="grid gap-2.5">
                  {/* Address */}
                  <div className="grid grid-cols-[22px_1fr] gap-2 items-start">
                    <dt className="text-center">
                      <MapPin className="h-[22px] w-[22px] text-gray-500 inline-block" aria-hidden="true" />
                    </dt>
                    <dd className="text-sm text-gray-700 break-words leading-5">{depot.address}</dd>
                  </div>

                  {/* Contact Person */}
                  {depot.contactPerson && (
                    <div className="grid grid-cols-[22px_1fr] gap-2 items-start">
                      <dt className="text-center">
                        <User className="h-[22px] w-[22px] text-gray-500 inline-block" aria-hidden="true" />
                      </dt>
                      <dd className="text-sm text-gray-700 break-words leading-5">{depot.contactPerson}</dd>
                    </div>
                  )}

                  {/* Email */}
                  <div className="grid grid-cols-[22px_1fr] gap-2 items-start">
                    <dt className="text-center">
                      <Mail className="h-[22px] w-[22px] text-gray-500 inline-block" aria-hidden="true" />
                    </dt>
                    <dd className="text-sm text-gray-700 break-words leading-5">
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
                        <Phone className="h-[22px] w-[22px] text-gray-500 inline-block" aria-hidden="true" />
                      </dt>
                      <dd className="text-sm text-gray-700 break-words leading-5">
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