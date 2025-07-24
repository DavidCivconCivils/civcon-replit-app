import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Edit, Trash2, MapPin, Phone, User, Package } from "lucide-react";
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
import { insertDeliveryAddressSchema, type DeliveryAddress, type InsertDeliveryAddress } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface DeliveryAddressManagerProps {
  depotId: number;
  depotName: string;
}

type FormValues = {
  name: string;
  address: string;
  what3words: string;
  siteContactName: string;
  siteContactPhone: string;
  isCollection: boolean;
};

const formSchema = insertDeliveryAddressSchema.omit({ depotId: true });

export function DeliveryAddressManager({ depotId, depotName }: DeliveryAddressManagerProps) {
  const [editingAddress, setEditingAddress] = useState<DeliveryAddress | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch delivery addresses for this depot
  const { data: addresses = [], isLoading, error } = useQuery<DeliveryAddress[]>({
    queryKey: [`/api/depots/${depotId}/delivery-addresses`],
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      address: "",
      what3words: "",
      siteContactName: "",
      siteContactPhone: "",
      isCollection: false,
    },
  });

  // Create delivery address mutation
  const createAddressMutation = useMutation({
    mutationFn: (data: InsertDeliveryAddress) => 
      apiRequest('POST', `/api/depots/${depotId}/delivery-addresses`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/depots/${depotId}/delivery-addresses`] });
      setDialogOpen(false);
      form.reset();
      toast({
        title: "Success",
        description: "Delivery address created successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create delivery address",
        variant: "destructive",
      });
    },
  });

  // Update delivery address mutation
  const updateAddressMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<InsertDeliveryAddress> }) =>
      apiRequest('PUT', `/api/delivery-addresses/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/depots/${depotId}/delivery-addresses`] });
      setDialogOpen(false);
      setEditingAddress(null);
      form.reset();
      toast({
        title: "Success",
        description: "Delivery address updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update delivery address",
        variant: "destructive",
      });
    },
  });

  // Delete delivery address mutation
  const deleteAddressMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/delivery-addresses/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/depots/${depotId}/delivery-addresses`] });
      toast({
        title: "Success",
        description: "Delivery address deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error", 
        description: error.message || "Failed to delete delivery address",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormValues) => {
    const addressData = { ...data, depotId };

    if (editingAddress) {
      updateAddressMutation.mutate({ id: editingAddress.id, data: addressData });
    } else {
      createAddressMutation.mutate(addressData);
    }
  };

  const handleEdit = (address: DeliveryAddress) => {
    setEditingAddress(address);
    form.reset({
      name: address.name,
      address: address.address,
      what3words: address.what3words,
      siteContactName: address.siteContactName,
      siteContactPhone: address.siteContactPhone,
      isCollection: address.isCollection,
    });
    setDialogOpen(true);
  };

  const handleDelete = (address: DeliveryAddress) => {
    if (confirm(`Are you sure you want to delete ${address.name}?`)) {
      deleteAddressMutation.mutate(address.id);
    }
  };

  const handleOpenDialog = () => {
    setEditingAddress(null);
    form.reset({
      name: "",
      address: "",
      what3words: "",
      siteContactName: "",
      siteContactPhone: "",
      isCollection: false,
    });
    setDialogOpen(true);
  };

  // Always add collection option as the first item if it doesn't exist
  const addressesWithCollection = addresses.length === 0 || !addresses.some(addr => addr.isCollection) 
    ? [{ 
        id: 0, 
        name: "Collection from Depot", 
        address: "", 
        what3words: "", 
        siteContactName: "", 
        siteContactPhone: "",
        isCollection: true,
        depotId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      } as DeliveryAddress, ...addresses]
    : addresses;

  if (isLoading) {
    return <div className="text-center py-4">Loading delivery addresses...</div>;
  }

  if (error) {
    return <div className="text-center py-4 text-red-500">Error loading delivery addresses</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h4 className="font-medium">Delivery Addresses</h4>
          <p className="text-sm text-muted-foreground">
            Manage delivery locations for {depotName}
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={handleOpenDialog} size="sm" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Add Address
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {editingAddress ? "Edit Delivery Address" : "Add New Delivery Address"}
              </DialogTitle>
            </DialogHeader>
            
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Location Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Main Site, Warehouse A, Office Block" {...field} />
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
                      <FormLabel>Full Address</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Complete delivery address" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="what3words"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>What3Words</FormLabel>
                      <FormControl>
                        <Input placeholder="///example.location.words" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="siteContactName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Site Contact Name</FormLabel>
                      <FormControl>
                        <Input placeholder="On-site contact person" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="siteContactPhone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Site Contact Phone</FormLabel>
                      <FormControl>
                        <Input placeholder="Site contact phone number" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="isCollection"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>Collection Point</FormLabel>
                        <p className="text-sm text-muted-foreground">
                          Mark this as a collection location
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
                    disabled={createAddressMutation.isPending || updateAddressMutation.isPending}
                  >
                    {editingAddress ? "Update" : "Create"}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-3">
        {addressesWithCollection.map((address) => (
          <Card key={address.id} className="p-4">
            <div className="flex items-start justify-between">
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2">
                  <h5 className="font-medium">{address.name}</h5>
                  {address.isCollection && (
                    <Badge variant="secondary" className="text-xs">
                      <Package className="h-3 w-3 mr-1" />
                      Collection
                    </Badge>
                  )}
                </div>
                
                {address.address && (
                  <div className="flex items-start gap-2 text-sm text-muted-foreground">
                    <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
                    <span>{address.address}</span>
                  </div>
                )}
                
                {address.what3words && (
                  <div className="text-sm text-muted-foreground">
                    <strong>What3Words:</strong> {address.what3words}
                  </div>
                )}
                
                {address.siteContactName && (
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <User className="h-4 w-4" />
                      <span>{address.siteContactName}</span>
                    </div>
                    {address.siteContactPhone && (
                      <div className="flex items-center gap-1">
                        <Phone className="h-4 w-4" />
                        <span>{address.siteContactPhone}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              
              {address.id !== 0 && (
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleEdit(address)}
                    className="h-8 w-8 p-0"
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(address)}
                    className="h-8 w-8 p-0 text-red-500 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>
      
      {addressesWithCollection.length === 1 && (
        <div className="text-center py-4 text-muted-foreground">
          <p>Collection from depot is always available.</p>
          <p>Add delivery addresses for specific locations.</p>
        </div>
      )}
    </div>
  );
}