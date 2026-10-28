import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Badge } from '@/components/ui/badge';
import { Plus, MapPin, Truck, Edit2, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import type { ProjectDeliveryAddress } from '@shared/schema';
import { getApiErrorMessage } from '@/components/requisitions/requisitionHelpers';

const deliveryAddressSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
  address: z.string().optional(),
  what3words: z.string().optional(),
  siteContactName: z.string().optional(),
  siteContactPhone: z.string().optional(),
  siteContactEmail: z.string().optional(),
  deliveryInstructions: z.string().optional(),
  isCollection: z.boolean().default(false),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.number().default(0),
});

type DeliveryAddressForm = z.infer<typeof deliveryAddressSchema>;

interface ProjectDeliveryManagerProps {
  projectId: number;
}

export function ProjectDeliveryManager({ projectId }: ProjectDeliveryManagerProps) {
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<ProjectDeliveryAddress | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: deliveryAddresses, isLoading } = useQuery({
    queryKey: [`/api/projects/${projectId}/delivery-addresses`],
    queryFn: async () => {
      const response = await fetch(`/api/projects/${projectId}/delivery-addresses`);
      if (!response.ok) return [];
      return response.json();
    },
    staleTime: 0, // Always fetch fresh data
    gcTime: 0, // Don't cache
  });

  const form = useForm<DeliveryAddressForm>({
    resolver: zodResolver(deliveryAddressSchema),
    defaultValues: {
      name: '',
      description: '',
      address: '',
      what3words: '',
      siteContactName: '',
      siteContactPhone: '',
      siteContactEmail: '',
      deliveryInstructions: '',
      isCollection: false,
      isDefault: false,
      isActive: true,
      sortOrder: 0,
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: DeliveryAddressForm) =>
      apiRequest('POST', `/api/projects/${projectId}/delivery-addresses`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${projectId}/delivery-addresses`] });
      form.reset();
      setIsAddDialogOpen(false);
      toast({
        title: 'Success',
        description: 'Delivery address created successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: getApiErrorMessage(error, 'Failed to create delivery address'),
        variant: 'destructive',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<DeliveryAddressForm> }) =>
      apiRequest('PUT', `/api/projects/delivery-addresses/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${projectId}/delivery-addresses`] });
      setEditingAddress(null);
      form.reset();
      toast({
        title: 'Success',
        description: 'Delivery address updated successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: getApiErrorMessage(error, 'Failed to update delivery address'),
        variant: 'destructive',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiRequest('DELETE', `/api/projects/delivery-addresses/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${projectId}/delivery-addresses`] });
      toast({
        title: 'Success',
        description: 'Delivery address deleted successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: getApiErrorMessage(error, 'Failed to delete delivery address'),
        variant: 'destructive',
      });
    },
  });

  const onSubmit = (data: DeliveryAddressForm) => {
    if (editingAddress) {
      updateMutation.mutate({ id: editingAddress.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (address: ProjectDeliveryAddress) => {
    setEditingAddress(address);
    form.reset({
      name: address.name,
      description: (address as any).description || '',
      address: address.address || '',
      what3words: address.what3words || '',
      siteContactName: address.siteContactName || '',
      siteContactPhone: address.siteContactPhone || '',
      siteContactEmail: (address as any).siteContactEmail || '',
      deliveryInstructions: (address as any).deliveryInstructions || '',
      isCollection: address.isCollection,
      isDefault: address.isDefault,
      isActive: (address as any).isActive ?? true,
      sortOrder: (address as any).sortOrder || 0,
    });
    setIsAddDialogOpen(true);
  };

  const handleDelete = (id: number) => {
    if (confirm('Are you sure you want to delete this delivery address?')) {
      deleteMutation.mutate(id);
    }
  };

  const handleNewAddress = () => {
    setEditingAddress(null);
    form.reset();
    setIsAddDialogOpen(true);
  };

  if (isLoading) {
    return <div>Loading delivery addresses...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium">Delivery Addresses</h3>
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={handleNewAddress} size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Add Address
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editingAddress ? 'Edit Delivery Address' : 'Add Delivery Address'}
              </DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Address Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Phase 1, Phase 2, Site Office, Collection" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Additional details about this location/phase"
                          rows={2}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                          <FormLabel>Collection Option</FormLabel>
                          <p className="text-sm text-muted-foreground">
                            Check if this is a collection option (items will be collected from supplier)
                          </p>
                        </div>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="isDefault"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel>Default Address</FormLabel>
                          <p className="text-sm text-muted-foreground">
                            Set as default delivery address for this project
                          </p>
                        </div>
                      </FormItem>
                    )}
                  />
                </div>

                {!form.watch('isCollection') && (
                  <>
                    <FormField
                      control={form.control}
                      name="address"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Address</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Enter the full delivery address"
                              rows={3}
                              {...field}
                            />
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
                            <Input
                              placeholder="///example.words.location"
                              {...field}
                            />
                          </FormControl>
                          <p className="text-sm text-muted-foreground">
                            Precise location using What3Words format
                          </p>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <FormField
                        control={form.control}
                        name="siteContactName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Site Contact Name</FormLabel>
                            <FormControl>
                              <Input placeholder="Site contact person" {...field} />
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
                              <Input placeholder="Contact phone number" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="siteContactEmail"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Site Contact Email</FormLabel>
                            <FormControl>
                              <Input placeholder="site.contact@example.com" type="email" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="deliveryInstructions"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Delivery Instructions</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Specific delivery instructions for this location (e.g., gate codes, access routes, parking)"
                              rows={3}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}

                <div className="flex justify-end space-x-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsAddDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                  >
                    {editingAddress ? 'Update' : 'Create'} Address
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      {deliveryAddresses && Array.isArray(deliveryAddresses) && deliveryAddresses.length > 0 ? (
        <div className="grid gap-4">
          {deliveryAddresses.map((address: ProjectDeliveryAddress) => (
            <div
              key={address.id}
              className="border rounded-lg p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h4 className="font-medium">{address.name}</h4>
                  <div className="flex gap-1">
                    {address.isCollection && (
                      <Badge variant="secondary">
                        <Truck className="h-3 w-3 mr-1" />
                        Collection
                      </Badge>
                    )}
                    {address.isDefault && (
                      <Badge variant="default">Default</Badge>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleEdit(address)}
                    aria-label={`Edit ${address.name}`}
                  >
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDelete(address.id)}
                    disabled={deleteMutation.isPending}
                    aria-label={`Delete ${address.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                {(address as any).description && (
                  <div className="text-sm text-muted-foreground">
                    <div className="font-medium">Description:</div>
                    <div>{(address as any).description}</div>
                  </div>
                )}

                {!address.isCollection && (
                  <>
                    {address.address && (
                      <div className="text-sm text-muted-foreground">
                        <div className="font-medium">Address:</div>
                        <div>{address.address}</div>
                      </div>
                    )}
                    
                    {address.what3words && (
                      <div className="flex items-center gap-2 text-sm">
                        <MapPin className="h-4 w-4" />
                        <span className="font-mono">{address.what3words}</span>
                      </div>
                    )}

                    {(address as any).deliveryInstructions && (
                      <div className="text-sm text-muted-foreground">
                        <div className="font-medium">Delivery Instructions:</div>
                        <div>{(address as any).deliveryInstructions}</div>
                      </div>
                    )}
                  </>
                )}

                {(address.siteContactName || address.siteContactPhone || (address as any).siteContactEmail) && (
                  <div className="text-sm">
                    <div className="font-medium">Site Contact:</div>
                    <div className="text-muted-foreground space-y-1">
                      {address.siteContactName && <div>{address.siteContactName}</div>}
                      {address.siteContactPhone && <div>📞 {address.siteContactPhone}</div>}
                      {(address as any).siteContactEmail && <div>📧 {(address as any).siteContactEmail}</div>}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center text-muted-foreground py-8 border rounded-lg border-dashed">
          <MapPin className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No delivery addresses configured</p>
          <p className="text-sm">Add phases, locations, and collection options for this project</p>
        </div>
      )}
    </div>
  );
}