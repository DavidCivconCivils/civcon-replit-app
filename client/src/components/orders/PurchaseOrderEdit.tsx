import { useEffect, useRef, useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Save, X, Plus, Trash2, ChevronDown, Check } from "lucide-react";
import type { Project, Supplier } from "@shared/schema";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";

const purchaseOrderEditSchema = z.object({
  projectId: z.number().positive("Project is required"),
  poNumber: z.string().min(1, "PO number is required"),
  issueDate: z.string().optional(),
  status: z.enum(["pending", "issued", "cancelled"]),
  items: z.array(z.object({
    id: z.number().optional(),
    description: z.string().min(1, "Description is required"),
    quantity: z.coerce.number().min(0.001, "Quantity must be at least 0.001"),
    unit: z.string().min(1, "Unit is required"),
    unitPrice: z.coerce.number().min(0, "Unit price cannot be negative"),
  })).min(1, "At least one item is required"),
});

type PurchaseOrderEditFormValues = z.infer<typeof purchaseOrderEditSchema>;

interface PurchaseOrderEditProps {
  purchaseOrderId: number;
  onClose: () => void;
}

export default function PurchaseOrderEdit({ purchaseOrderId, onClose }: PurchaseOrderEditProps) {
  const { toast } = useToast();
  const [projectSearchOpen, setProjectSearchOpen] = useState(false);
  const [projectSearchTerm, setProjectSearchTerm] = useState("");

  // Fetch purchase order details
  const { data: orderData, isLoading } = useQuery({
    queryKey: ['/api/purchase-orders', purchaseOrderId],
    queryFn: async () => {
      const response = await apiRequest('GET', `/api/purchase-orders/${purchaseOrderId}`);
      return response.json();
    },
  });

  // Fetch reference data
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
  });

  const form = useForm<PurchaseOrderEditFormValues>({
    resolver: zodResolver(purchaseOrderEditSchema),
    defaultValues: {
      projectId: 0,
      poNumber: "",
      issueDate: "",
      status: "pending",
      items: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items"
  });

  // Populate the form once per order so background refetches don't overwrite edits
  const initialisedForId = useRef<number | null>(null);
  useEffect(() => {
    if (orderData && initialisedForId.current !== purchaseOrderId) {
      initialisedForId.current = purchaseOrderId;
      // Get items from the purchase order response
      const items = orderData.items || [];
      
      // Get projectId from the requisition object
      const projectId = orderData.requisition?.projectId || orderData.projectId || 0;
      
      form.reset({
        projectId: projectId,
        poNumber: orderData.poNumber || "",
        issueDate: orderData.issueDate ? orderData.issueDate.split('T')[0] : "",
        status: ["pending", "issued", "cancelled"].includes(orderData.status) ? orderData.status : "pending",
        items: items.map((item: any) => ({
          id: item.id,
          description: item.description || "",
          quantity: parseFloat(item.quantity?.toString() || "0"),
          unit: item.unit || "",
          unitPrice: parseFloat(item.unitPrice?.toString() || "0"),
        })),
      });
    }
  }, [orderData, form, purchaseOrderId]);

  // Update purchase order mutation
  const updatePurchaseOrderMutation = useMutation({
    mutationFn: async (data: PurchaseOrderEditFormValues) => {
      // Calculate total amount from items
      const totalAmount = data.items.reduce((sum, item) => {
        return sum + (item.quantity * item.unitPrice);
      }, 0);
      
      const updateData = {
        projectId: data.projectId,
        poNumber: data.poNumber,
        ...(data.issueDate ? { issueDate: data.issueDate } : {}),
        status: data.status,
        totalAmount: totalAmount.toFixed(2),
        items: data.items.map(item => ({
          ...item,
          unitPrice: item.unitPrice.toString(),
          totalPrice: (item.quantity * item.unitPrice).toFixed(2),
        })),
      };
      
      return apiRequest('PUT', `/api/purchase-orders/${purchaseOrderId}`, updateData);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Purchase order updated successfully",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders', purchaseOrderId] });
      onClose();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to update purchase order"),
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: PurchaseOrderEditFormValues) => {
    updatePurchaseOrderMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Loading purchase order...</p>
      </div>
    );
  }

  if (!orderData) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Purchase order not found</p>
      </div>
    );
  }

  const project = orderData?.project;
  const supplier = orderData?.supplier;
  const requisition = orderData?.requisition;
  // Issuing goes through POST /issue, so 'issued' is only selectable when already issued.
  const isAlreadyIssued = orderData?.status === "issued";

  return (
    <Form {...form}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold">Edit Purchase Order</h2>
            <p className="text-muted-foreground">
              Editing PO #{orderData?.poNumber || 'Unknown'} for Requisition #{requisition?.requisitionNumber || 'Unknown'}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <Separator />

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Purchase Order Details */}
            <Card>
              <CardHeader>
                <CardTitle>Purchase Order Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="poNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>PO Number</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Enter PO number" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="issueDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Issue Date (optional)</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value ?? ""} type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="max-w-[calc(100vw-2rem)] max-h-[40vh] overflow-y-auto">
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="issued" disabled={!isAlreadyIssued}>Issued</SelectItem>
                          <SelectItem value="cancelled">Cancelled</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Calculated Total Display */}
                <div className="pt-4 border-t">
                  <Label className="text-sm font-medium">Calculated Total</Label>
                  <p className="text-2xl font-bold text-primary">
                    {formatCurrency(
                      form.watch("items")?.reduce((sum, item) => {
                        return sum + ((item?.quantity || 0) * (item?.unitPrice || 0));
                      }, 0) || 0
                    )}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Related Information */}
            <div className="space-y-6">
              {/* Project Selection */}
              <Card>
                <CardHeader>
                  <CardTitle>Project Information</CardTitle>
                </CardHeader>
                <CardContent>
                  <FormField
                    control={form.control}
                    name="projectId"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Project *</FormLabel>
                        <Popover open={projectSearchOpen} onOpenChange={setProjectSearchOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  "w-full justify-between",
                                  !field.value && "text-muted-foreground"
                                )}
                              >
                                {field.value
                                  ? projects.find((p) => p.id === field.value)?.name
                                  : "Select project"}
                                <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[400px] max-w-[calc(100vw-2rem)] p-0">
                            <Command shouldFilter={false}>
                              <CommandInput 
                                placeholder="Search projects..." 
                                value={projectSearchTerm}
                                onValueChange={setProjectSearchTerm}
                              />
                              <CommandList className="max-h-[40vh] overflow-y-auto">
                                <CommandEmpty>No projects found.</CommandEmpty>
                                <CommandGroup>
                                  {projects
                                    .filter((project) => {
                                      if (!projectSearchTerm) return true;
                                      const searchLower = projectSearchTerm.toLowerCase();
                                      return (
                                        project.name.toLowerCase().includes(searchLower) ||
                                        project.contractNumber.toLowerCase().includes(searchLower)
                                      );
                                    })
                                    .map((project) => (
                                    <CommandItem
                                      key={project.id}
                                      value={String(project.id)}
                                      onSelect={() => {
                                        field.onChange(project.id);
                                        setProjectSearchOpen(false);
                                        setProjectSearchTerm("");
                                      }}
                                      className="cursor-pointer"
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          project.id === field.value
                                            ? "opacity-100"
                                            : "opacity-0"
                                        )}
                                      />
                                      <div className="flex flex-col">
                                        <span>{project.name}</span>
                                        <span className="text-xs text-muted-foreground">
                                          {project.contractNumber}
                                        </span>
                                      </div>
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  {/* Display selected project details */}
                  {form.watch("projectId") && projects.find(p => p.id === form.watch("projectId")) && (
                    <div className="mt-4 space-y-2 border-t pt-4">
                      <div>
                        <Label className="text-sm font-medium">Contract Number</Label>
                        <p className="text-sm text-muted-foreground">
                          {projects.find(p => p.id === form.watch("projectId"))?.contractNumber}
                        </p>
                      </div>
                      <div>
                        <Label className="text-sm font-medium">Status</Label>
                        <p className="text-sm text-muted-foreground capitalize">
                          {projects.find(p => p.id === form.watch("projectId"))?.status}
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Supplier Information */}
              {supplier && (
                <Card>
                  <CardHeader>
                    <CardTitle>Supplier Information</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div>
                      <Label className="text-sm font-medium">Supplier Name</Label>
                      <p className="text-sm text-muted-foreground">{supplier.name}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium">Contact Person</Label>
                      <p className="text-sm text-muted-foreground">{supplier.contactPerson}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium">Email</Label>
                      <p className="text-sm text-muted-foreground">{supplier.email}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium">Phone</Label>
                      <p className="text-sm text-muted-foreground">{supplier.phone}</p>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          {/* Editable Items */}
          <Card>
            <CardHeader>
              <CardTitle className="flex justify-between items-center">
                Edit Items
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    append({ description: "", quantity: 1, unit: "", unitPrice: 0 });
                  }}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Add Item
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {fields.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground">No items added yet. Click "Add Item" to start.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {fields.map((field, index) => (
                    <div key={field.id} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-4 p-4 border rounded-lg">
                      <div className="sm:col-span-2 md:col-span-2">
                        <FormField
                          control={form.control}
                          name={`items.${index}.description`}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Description</FormLabel>
                              <FormControl>
                                <Input {...field} placeholder="Item description" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      
                      <div>
                        <FormField
                          control={form.control}
                          name={`items.${index}.quantity`}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Quantity</FormLabel>
                              <FormControl>
                                <Input {...field} type="number" min="0.001" step="0.001" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      
                      <div>
                        <FormField
                          control={form.control}
                          name={`items.${index}.unit`}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Unit</FormLabel>
                              <FormControl>
                                <Input {...field} placeholder="e.g., each, kg, m" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      
                      <div>
                        <FormField
                          control={form.control}
                          name={`items.${index}.unitPrice`}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Unit Price</FormLabel>
                              <FormControl>
                                <Input {...field} type="number" step="0.01" min="0" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      
                      <div className="flex items-end sm:col-span-2 md:col-span-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => remove(index)}
                          className="text-red-600 hover:text-red-700 w-full md:w-auto"
                          aria-label={`Remove item ${index + 1}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Delivery Information */}
          {requisition && (
            <Card>
              <CardHeader>
                <CardTitle>Delivery Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div>
                  <Label className="text-sm font-medium">Delivery Date</Label>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(requisition.deliveryDate)}
                  </p>
                </div>
                <div>
                  <Label className="text-sm font-medium">Delivery Address</Label>
                  <p className="text-sm text-muted-foreground">{requisition.deliveryAddress}</p>
                </div>
                {requisition.deliveryInstructions && (
                  <div>
                    <Label className="text-sm font-medium">Delivery Instructions</Label>
                    <p className="text-sm text-muted-foreground">{requisition.deliveryInstructions}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Form Actions */}
          <div className="flex flex-col gap-2 pt-4 sm:flex-row">
            <Button
              type="submit"
              disabled={updatePurchaseOrderMutation.isPending}
              className="flex items-center justify-center gap-2 w-full sm:w-auto"
            >
              {updatePurchaseOrderMutation.isPending ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-r-transparent" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Changes
            </Button>
            <Button type="button" variant="outline" onClick={onClose} className="w-full sm:w-auto">
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </Form>
  );
}