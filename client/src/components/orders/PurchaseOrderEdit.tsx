import { useEffect, useState } from "react";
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

const purchaseOrderEditSchema = z.object({
  projectId: z.number().positive("Project is required"),
  poNumber: z.string().min(1, "PO number is required"),
  issueDate: z.string().min(1, "Issue date is required"),
  status: z.enum(["draft", "issued", "confirmed", "delivered", "completed", "cancelled", "on_hold"]),
  items: z.array(z.object({
    id: z.number().optional(),
    description: z.string().min(1, "Description is required"),
    quantity: z.coerce.number().positive("Quantity must be positive"),
    unit: z.string().min(1, "Unit is required"),
    unitPrice: z.coerce.number().positive("Unit price must be positive"),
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
      const response = await fetch(`/api/purchase-orders/${purchaseOrderId}`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error('Failed to fetch purchase order');
      }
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
      status: "draft",
      items: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items"
  });

  // Populate form with purchase order data
  useEffect(() => {
    if (orderData) {
      // Get items from the purchase order response
      const items = orderData.items || [];
      
      // Get projectId from the requisition object
      const projectId = orderData.requisition?.projectId || orderData.projectId || 0;
      
      form.reset({
        projectId: projectId,
        poNumber: orderData.poNumber || "",
        issueDate: orderData.issueDate ? orderData.issueDate.split('T')[0] : "",
        status: orderData.status || "draft",
        items: items.map((item: any) => ({
          id: item.id,
          description: item.description || "",
          quantity: parseFloat(item.quantity?.toString() || "0"),
          unit: item.unit || "",
          unitPrice: parseFloat(item.unitPrice?.toString() || "0"),
        })),
      });
      
      console.log("PurchaseOrderEdit - Form values after reset:", form.getValues());
    }
  }, [orderData, form]);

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
        issueDate: data.issueDate,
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
        description: error.message || "Failed to update purchase order",
        variant: "destructive",
      });
    },
  });

  // Calculate totals automatically
  const calculateTotals = () => {
    const items = form.getValues("items");
    let grandTotal = 0;

    items.forEach((item) => {
      const quantity = parseFloat(item.quantity?.toString() || "0");
      const unitPrice = parseFloat(item.unitPrice?.toString() || "0");
      const totalPrice = quantity * unitPrice;
      
      grandTotal += totalPrice;
    });
  };

  const onSubmit = (data: PurchaseOrderEditFormValues) => {
    updatePurchaseOrderMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center">
        <p className="text-neutral-textLight">Loading purchase order...</p>
      </div>
    );
  }

  if (!orderData) {
    return (
      <div className="p-8 text-center">
        <p className="text-neutral-textLight">Purchase order not found</p>
      </div>
    );
  }

  const project = orderData?.project;
  const supplier = orderData?.supplier;
  const requisition = orderData?.requisition;

  return (
    <Form {...form}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold">Edit Purchase Order</h2>
            <p className="text-neutral-textLight">
              Editing PO #{orderData?.poNumber || 'Unknown'} for Requisition #{requisition?.requisitionNumber || 'Unknown'}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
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
                      <FormLabel>Issue Date</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" />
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
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="issued">Issued</SelectItem>
                          <SelectItem value="confirmed">Confirmed</SelectItem>
                          <SelectItem value="delivered">Delivered</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="cancelled">Cancelled</SelectItem>
                          <SelectItem value="on_hold">On Hold</SelectItem>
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
                                    <div
                                      key={project.id}
                                      onClick={() => {
                                        field.onChange(project.id);
                                        setProjectSearchOpen(false);
                                        setProjectSearchTerm("");
                                      }}
                                      className="relative flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-accent hover:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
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
                                    </div>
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
                        <p className="text-sm text-neutral-textLight">
                          {projects.find(p => p.id === form.watch("projectId"))?.contractNumber}
                        </p>
                      </div>
                      <div>
                        <Label className="text-sm font-medium">Status</Label>
                        <p className="text-sm text-neutral-textLight capitalize">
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
                      <p className="text-sm text-neutral-textLight">{supplier.name}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium">Contact Person</Label>
                      <p className="text-sm text-neutral-textLight">{supplier.contactPerson}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium">Email</Label>
                      <p className="text-sm text-neutral-textLight">{supplier.email}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium">Phone</Label>
                      <p className="text-sm text-neutral-textLight">{supplier.phone}</p>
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
                    calculateTotals();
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
                  <p className="text-neutral-textLight">No items added yet. Click "Add Item" to start.</p>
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
                                <Input {...field} type="number" min="1" />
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
                  <p className="text-sm text-neutral-textLight">
                    {formatDate(requisition.deliveryDate)}
                  </p>
                </div>
                <div>
                  <Label className="text-sm font-medium">Delivery Address</Label>
                  <p className="text-sm text-neutral-textLight">{requisition.deliveryAddress}</p>
                </div>
                {requisition.deliveryInstructions && (
                  <div>
                    <Label className="text-sm font-medium">Delivery Instructions</Label>
                    <p className="text-sm text-neutral-textLight">{requisition.deliveryInstructions}</p>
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