import React, { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Requisition, Project, Supplier, RequisitionItem, insertRequisitionSchema, insertRequisitionItemSchema } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Edit2, Save, X, Plus, Trash2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";

interface RequisitionViewEditProps {
  requisitionId: number;
  onClose: () => void;
  allowEdit?: boolean;
}

const requisitionEditSchema = insertRequisitionSchema.extend({
  items: z.array(z.object({
    id: z.number().optional(),
    tempId: z.number().optional(), // Add tempId for new items
    description: z.string().min(1, "Description is required"),
    quantity: z.coerce.number().positive("Quantity must be positive"),
    unit: z.string().min(1, "Unit is required"),
    unitPrice: z.coerce.number().positive("Unit price must be positive"),
  })).min(1, "At least one item is required")
}).omit({ 
  requestedById: true,
  status: true,
  supplierDepotId: true,
  rejectionReason: true
});

type RequisitionEditValues = z.infer<typeof requisitionEditSchema>;

export default function RequisitionViewEdit({ requisitionId, onClose, allowEdit = false }: RequisitionViewEditProps) {
  const [isEditing, setIsEditing] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();

  // Fetch requisition details
  const { data: requisition, isLoading } = useQuery<Requisition & {
    project: Project;
    supplier: Supplier;
    depot?: {
      id: number;
      name: string;
      address: string;
      email: string;
      phone?: string;
      contactPerson?: string;
    };
    user: { firstName: string; lastName: string; email: string };
  }>({
    queryKey: ['/api/requisitions', requisitionId],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}`);
      return res.json();
    },
  });

  // Fetch requisition items
  const { data: items = [] } = useQuery<RequisitionItem[]>({
    queryKey: ['/api/requisitions', requisitionId, 'items'],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}/items`);
      return res.json();
    },
  });



  // Fetch projects and suppliers for editing
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
    enabled: isEditing,
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    enabled: isEditing,
  });

  // Sort projects numerically by contract number
  const sortedProjects = React.useMemo(() => {
    return [...projects].sort((a, b) => {
      const aNum = parseInt(a.contractNumber?.replace(/\D/g, '') || '0');
      const bNum = parseInt(b.contractNumber?.replace(/\D/g, '') || '0');
      return aNum - bNum;
    });
  }, [projects]);

  // Sort suppliers alphabetically by name
  const sortedSuppliers = React.useMemo(() => {
    return [...suppliers].sort((a, b) => a.name.localeCompare(b.name));
  }, [suppliers]);

  const form = useForm<RequisitionEditValues>({
    resolver: zodResolver(requisitionEditSchema),
    defaultValues: {
      projectId: 0,
      supplierId: 0,
      requestDate: "",
      deliveryDate: "",
      deliveryMethod: "delivered",
      deliveryAddress: "",
      deliveryInstructions: "",
      totalAmount: "0.00",
      items: []
    }
  });

  // Remove the useFieldArray hook since we're managing items manually
  // const { fields, append, remove } = useFieldArray({
  //   control: form.control,
  //   name: "items"
  // });

  // Update form when requisition data loads
  useEffect(() => {
    if (requisition && items.length > 0) {
      form.reset({
        projectId: requisition.projectId,
        supplierId: requisition.supplierId,
        requestDate: requisition.requestDate,
        deliveryDate: requisition.deliveryDate,
        deliveryMethod: requisition.deliveryMethod || "delivered",
        deliveryAddress: requisition.deliveryAddress,
        deliveryInstructions: requisition.deliveryInstructions || "",
        totalAmount: requisition.totalAmount,
        items: items.map(item => ({
          id: item.id,
          description: item.description,
          quantity: parseFloat(item.quantity?.toString() || "0"),
          unit: item.unit,
          unitPrice: parseFloat(item.unitPrice?.toString() || "0")
        }))
      });
    }
  }, [requisition, items, form]);

  // Automatically recalculate totals when items change
  useEffect(() => {
    const subscription = form.watch((value, { name }) => {
      // Recalculate when items array or any item field changes
      if (name?.startsWith('items')) {
        const items = form.getValues("items");
        const grandTotal = items.reduce((sum, item) => {
          const quantity = parseFloat(item.quantity?.toString() || "0");
          const unitPrice = parseFloat(item.unitPrice?.toString() || "0");
          return sum + (quantity * unitPrice);
        }, 0);
        form.setValue("totalAmount", grandTotal.toFixed(2), { shouldValidate: false });
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  // Update requisition mutation
  const updateRequisitionMutation = useMutation({
    mutationFn: async (data: RequisitionEditValues) => {
      console.log("updateRequisitionMutation called with:", data);
      
      // Calculate total amount from items
      const totalAmount = data.items.reduce((sum, item) => {
        return sum + (item.quantity * item.unitPrice);
      }, 0);
      
      const updateData = {
        ...data,
        requestedById: requisition?.requestedById,
        deliveryMethod: data.deliveryMethod || "delivered",
        totalAmount: totalAmount.toFixed(2),
        items: data.items.map(item => ({
          ...item,
          unitPrice: item.unitPrice.toString(),
          totalPrice: (item.quantity * item.unitPrice).toFixed(2),
        })),
      };
      
      console.log("Sending update data:", updateData);
      const response = await apiRequest('PUT', `/api/requisitions/${requisitionId}`, updateData);
      console.log("Update response status:", response.status);
      
      if (!response.ok) {
        const errorData = await response.text();
        console.error("Update failed with:", errorData);
        throw new Error(`Update failed: ${response.status} - ${errorData}`);
      }
      
      return response;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Requisition updated successfully",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions', requisitionId] });
      setIsEditing(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update requisition",
        variant: "destructive",
      });
    },
  });

  const handleEdit = () => {
    setIsEditing(true);
    // Populate form data when entering edit mode
    if (requisition && items.length > 0) {
      form.reset({
        projectId: requisition.projectId,
        supplierId: requisition.supplierId,
        requestDate: requisition.requestDate,
        deliveryDate: requisition.deliveryDate,
        deliveryAddress: requisition.deliveryAddress,
        deliveryInstructions: requisition.deliveryInstructions || "",
        items: items.map(item => ({
          id: item.id,
          description: item.description,
          quantity: parseFloat(item.quantity?.toString() || "0"),
          unit: item.unit,
          unitPrice: parseFloat(item.unitPrice?.toString() || "0"),
        }))
      });
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    if (requisition && items.length > 0) {
      form.reset({
        projectId: requisition.projectId,
        supplierId: requisition.supplierId,
        requestDate: requisition.requestDate,
        deliveryDate: requisition.deliveryDate,
        deliveryAddress: requisition.deliveryAddress,
        deliveryInstructions: requisition.deliveryInstructions || "",
        totalAmount: requisition.totalAmount,
        items: items.map(item => ({
          id: item.id,
          description: item.description,
          quantity: parseFloat(item.quantity?.toString() || "0"),
          unit: item.unit,
          unitPrice: parseFloat(item.unitPrice?.toString() || "0"),
        }))
      });
    }
  };

  const handleSave = async (data: RequisitionEditValues) => {
    console.log("handleSave called with data:", data);
    console.log("Form errors:", form.formState.errors);
    console.log("Current user role:", user?.role);
    console.log("User ID:", user?.id);
    updateRequisitionMutation.mutate(data);
  };

  const addItem = () => {
    const currentItems = form.getValues("items");
    form.setValue("items", [
      ...currentItems,
      {
        description: "",
        quantity: 1,
        unit: "Each",
        unitPrice: 0,
        tempId: Date.now() + Math.random() // Add temporary ID for new items
      }
    ]);
    calculateTotals();
  };

  const removeItem = (index: number) => {
    const currentItems = form.getValues("items");
    console.log('Removing item at index:', index);
    console.log('Current items before removal:', currentItems);
    console.log('Item being removed:', currentItems[index]);
    
    // Create a new array without the item at the specified index
    const newItems = currentItems.filter((_, i) => i !== index);
    console.log('Items after removal:', newItems);
    
    form.setValue("items", newItems);
    calculateTotals();
  };

  // Calculate totals automatically - optimized with debouncing
  const calculateTotals = React.useCallback(() => {
    const items = form.getValues("items");
    let grandTotal = 0;

    items.forEach((item) => {
      const quantity = parseFloat(item.quantity?.toString() || "0");
      const unitPrice = parseFloat(item.unitPrice?.toString() || "0");
      const totalPrice = quantity * unitPrice;
      
      grandTotal += totalPrice;
    });
    
    // Update total amount in form
    form.setValue("totalAmount", grandTotal.toFixed(2));
  }, [form]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
      </div>
    );
  }

  if (!requisition) {
    return (
      <div className="text-center p-8">
        <p className="text-neutral-textLight">Requisition not found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">{requisition.requisitionNumber}</h2>
          <div className="flex items-center gap-2">
            <span className="text-neutral-textLight">Status:</span>
            <StatusBadge status={requisition.status} variant="detailed" />
          </div>
        </div>
        <div className="flex gap-2">
          {allowEdit && !isEditing && (
            <Button onClick={handleEdit} variant="outline">
              <Edit2 className="h-4 w-4 mr-2" />
              Edit
            </Button>
          )}
          {isEditing && (
            <>
              <Button onClick={handleCancel} variant="outline">
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
              <Button 
                onClick={() => {
                  console.log("Save button clicked!");
                  console.log("Form values:", form.getValues());
                  console.log("Form errors:", form.formState.errors);
                  form.handleSubmit(handleSave)();
                }} 
                disabled={updateRequisitionMutation.isPending}
              >
                <Save className="h-4 w-4 mr-2" />
                Save
              </Button>
            </>
          )}
          <Button onClick={onClose} variant="outline">
            Close
          </Button>
        </div>
      </div>

      {isEditing ? (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSave)} className="space-y-6">
            {/* Project and Supplier Selection */}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="projectId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Project</FormLabel>
                    <Select onValueChange={(value) => field.onChange(parseInt(value))} value={field.value?.toString()}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select project" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {sortedProjects.map((project) => (
                          <SelectItem key={project.id} value={project.id.toString()}>
                            {project.name} ({project.contractNumber})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="supplierId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Supplier</FormLabel>
                    <Select onValueChange={(value) => field.onChange(parseInt(value))} value={field.value?.toString()}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select supplier" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {sortedSuppliers.map((supplier) => (
                          <SelectItem key={supplier.id} value={supplier.id.toString()}>
                            {supplier.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Dates and Delivery */}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="requestDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Request Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="deliveryDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Delivery Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="deliveryAddress"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Delivery Address</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Enter delivery address" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="deliveryInstructions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Delivery Instructions</FormLabel>
                  <FormControl>
                    <Textarea {...field} value={field.value || ""} placeholder="Enter delivery instructions" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Items */}
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle>Items</CardTitle>
                  <Button type="button" onClick={addItem} variant="outline" size="sm">
                    <Plus className="h-4 w-4 mr-2" />
                    Add Item
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Description</TableHead>
                      <TableHead>Qty</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead>Unit Price</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {form.getValues("items").map((item, index) => (
                      <TableRow key={item.id || (item as any).tempId || `item-${index}`}>
                        <TableCell>
                          <FormField
                            control={form.control}
                            name={`items.${index}.description`}
                            render={({ field }) => (
                              <Input {...field} placeholder="Item description" />
                            )}
                          />
                        </TableCell>
                        <TableCell>
                          <FormField
                            control={form.control}
                            name={`items.${index}.quantity`}
                            render={({ field }) => (
                              <Input 
                                type="number" 
                                step="0.001"
                                {...field} 
                                onChange={(e) => {
                                  field.onChange(parseFloat(e.target.value) || 0);
                                }}
                                className="w-20"
                              />
                            )}
                          />
                        </TableCell>
                        <TableCell>
                          <FormField
                            control={form.control}
                            name={`items.${index}.unit`}
                            render={({ field }) => (
                              <Input {...field} className="w-20" />
                            )}
                          />
                        </TableCell>
                        <TableCell>
                          <FormField
                            control={form.control}
                            name={`items.${index}.unitPrice`}
                            render={({ field }) => (
                              <Input 
                              type="number"
                              step="0.01"
                              {...field} 
                              onChange={(e) => {
                                field.onChange(parseFloat(e.target.value) || 0);
                              }}
                              className="w-24" 
                            />
                            )}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="w-24 px-3 py-2 bg-gray-50 border rounded text-sm">
                            £{((item.quantity || 0) * (item.unitPrice || 0)).toFixed(2)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeItem(index)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                
                {/* Grand Total */}
                <div className="mt-4 pt-4 border-t">
                  <div className="flex justify-end">
                    <div className="text-lg font-semibold">
                      Total: £{form.watch("totalAmount") || "0.00"}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </form>
        </Form>
      ) : (
        <div className="space-y-6">
          {/* Project and Supplier Info */}
          <div className="grid grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Project Details</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <p><strong>Name:</strong> {requisition.project.name}</p>
                  <p><strong>Contract:</strong> {requisition.project.contractNumber}</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Supplier Details</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {/* Show depot information if available, otherwise show supplier information */}
                  {requisition.depot ? (
                    <>
                      <p><strong>Name:</strong> {requisition.supplier.name} - {requisition.depot.name}</p>
                      <p className="text-xs text-blue-600">(Depot Location)</p>
                      <p><strong>Address:</strong> {requisition.depot.address}</p>
                      <p><strong>Email:</strong> {requisition.depot.email}</p>
                      {requisition.depot.phone && <p><strong>Phone:</strong> {requisition.depot.phone}</p>}
                      {requisition.depot.contactPerson && <p><strong>Contact:</strong> {requisition.depot.contactPerson}</p>}
                    </>
                  ) : (
                    <>
                      <p><strong>Name:</strong> {requisition.supplier.name}</p>
                      <p><strong>Address:</strong> {requisition.supplier.address}</p>
                      <p><strong>Email:</strong> {requisition.supplier.email}</p>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Request Details */}
          <Card>
            <CardHeader>
              <CardTitle>Request Information</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p><strong>Request Date:</strong> {formatDate(requisition.requestDate)}</p>
                  <p><strong>Delivery Date:</strong> {formatDate(requisition.deliveryDate)}</p>
                </div>
                <div>
                  <p><strong>Requested By:</strong> {requisition.user.firstName} {requisition.user.lastName}</p>
                  <p><strong>Email:</strong> {requisition.user.email}</p>
                </div>
              </div>
              <div className="mt-4">
                <p><strong>Delivery Address:</strong> {requisition.deliveryAddress}</p>
                {requisition.deliveryInstructions && (
                  <p><strong>Delivery Instructions:</strong> {requisition.deliveryInstructions}</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Items */}
          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Unit Price</TableHead>
                    <TableHead>Total Price</TableHead>
                    <TableHead>VAT</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item, index) => (
                    <TableRow key={index}>
                      <TableCell>{item.description}</TableCell>
                      <TableCell>{item.quantity}</TableCell>
                      <TableCell>{item.unit}</TableCell>
                      <TableCell>{formatCurrency(parseFloat(item.unitPrice))}</TableCell>
                      <TableCell>{formatCurrency(parseFloat(item.totalPrice))}</TableCell>
                      <TableCell>{formatCurrency(parseFloat(item.vatAmount || "0"))}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="mt-4 text-right">
                <p className="text-lg font-bold">
                  Total: {formatCurrency(parseFloat(requisition.totalAmount))}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}