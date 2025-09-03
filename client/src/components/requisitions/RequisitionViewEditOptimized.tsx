import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Requisition, Project, Supplier, RequisitionItem, insertRequisitionSchema } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { formatDate } from "@/lib/utils";
import { Edit2, Save, X, Plus, Trash2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";

interface RequisitionViewEditOptimizedProps {
  requisitionId: number;
  onClose: () => void;
  allowEdit?: boolean;
}

const requisitionEditSchema = insertRequisitionSchema.extend({
  items: z.array(z.object({
    id: z.number().optional(),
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

// Optimized item row component
const ItemRow = React.memo(({ 
  item, 
  index, 
  onUpdate, 
  onDelete 
}: { 
  item: any; 
  index: number; 
  onUpdate: (index: number, field: string, value: any) => void;
  onDelete: (index: number) => void;
}) => {
  return (
    <TableRow key={item.id || item.tempId || `item-${index}`}>
      <TableCell>
        <Input 
          value={item.description || ""} 
          onChange={(e) => onUpdate(index, 'description', e.target.value)}
          placeholder="Item description" 
        />
      </TableCell>
      <TableCell>
        <Input 
          type="number" 
          step="0.001"
          value={item.quantity || 0}
          onChange={(e) => onUpdate(index, 'quantity', parseFloat(e.target.value) || 0)}
          className="w-20"
        />
      </TableCell>
      <TableCell>
        <Input 
          value={item.unit || ""} 
          onChange={(e) => onUpdate(index, 'unit', e.target.value)}
          className="w-20" 
        />
      </TableCell>
      <TableCell>
        <Input 
          type="number"
          step="0.01"
          value={item.unitPrice || 0}
          onChange={(e) => onUpdate(index, 'unitPrice', parseFloat(e.target.value) || 0)}
          className="w-24" 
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
          onClick={() => onDelete(index)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </TableCell>
    </TableRow>
  );
});

ItemRow.displayName = "ItemRow";

export default function RequisitionViewEditOptimized({ requisitionId, onClose, allowEdit = false }: RequisitionViewEditOptimizedProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const { toast } = useToast();
  const { user } = useAuth();

  // Fetch requisition details
  const { data: requisition, isLoading } = useQuery<Requisition & {
    project: Project;
    supplier: Supplier;
    depot?: any;
    user: { firstName: string; lastName: string; email: string };
  }>({
    queryKey: ['/api/requisitions', requisitionId],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}`);
      return res.json();
    },
  });

  // Fetch requisition items
  const { data: rawItems = [] } = useQuery<RequisitionItem[]>({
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

  // Sorted data
  const sortedProjects = useMemo(() => {
    return [...projects].sort((a, b) => {
      const aNum = parseInt(a.contractNumber?.replace(/\D/g, '') || '0');
      const bNum = parseInt(b.contractNumber?.replace(/\D/g, '') || '0');
      return aNum - bNum;
    });
  }, [projects]);

  const sortedSuppliers = useMemo(() => {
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

  // Initialize items when data loads
  useEffect(() => {
    if (rawItems.length > 0) {
      const formattedItems = rawItems.map(item => ({
        id: item.id,
        description: item.description,
        quantity: parseFloat(item.quantity?.toString() || "0"),
        unit: item.unit,
        unitPrice: parseFloat(item.unitPrice?.toString() || "0")
      }));
      setItems(formattedItems);
    }
  }, [rawItems]);

  // Calculate total
  const totalAmount = useMemo(() => {
    return items.reduce((sum, item) => {
      return sum + ((item.quantity || 0) * (item.unitPrice || 0));
    }, 0).toFixed(2);
  }, [items]);

  // Update item handler
  const handleItemUpdate = useCallback((index: number, field: string, value: any) => {
    setItems(prev => {
      const newItems = [...prev];
      newItems[index] = { ...newItems[index], [field]: value };
      return newItems;
    });
  }, []);

  // Delete item handler
  const handleItemDelete = useCallback((index: number) => {
    console.log('Deleting item at index:', index);
    setItems(prev => {
      const newItems = prev.filter((_, i) => i !== index);
      console.log('Items after deletion:', newItems);
      return newItems;
    });
  }, []);

  // Add item handler
  const handleAddItem = useCallback(() => {
    const newItem = {
      description: "",
      quantity: 1,
      unit: "Each",
      unitPrice: 0,
      tempId: Date.now() + Math.random()
    };
    setItems(prev => [...prev, newItem]);
  }, []);

  // Update requisition mutation
  const updateRequisitionMutation = useMutation({
    mutationFn: async (data: any) => {
      const updateData = {
        ...data,
        requestedById: requisition?.requestedById,
        totalAmount: totalAmount,
        items: items.map(item => ({
          ...item,
          unitPrice: item.unitPrice.toString(),
          totalPrice: (item.quantity * item.unitPrice).toFixed(2),
        })),
      };
      
      const response = await apiRequest('PUT', `/api/requisitions/${requisitionId}`, updateData);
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
    if (requisition) {
      form.reset({
        projectId: requisition.projectId,
        supplierId: requisition.supplierId,
        requestDate: requisition.requestDate,
        deliveryDate: requisition.deliveryDate,
        deliveryAddress: requisition.deliveryAddress,
        deliveryInstructions: requisition.deliveryInstructions || "",
      });
    }
  };

  const handleSave = async () => {
    const formData = form.getValues();
    const dataToSave = {
      ...formData,
      items: items
    };
    updateRequisitionMutation.mutate(dataToSave);
  };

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
              <Button onClick={() => setIsEditing(false)} variant="outline">
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
              <Button 
                onClick={handleSave} 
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
          <form className="space-y-6">
            {/* Basic fields */}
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

            {/* Items */}
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle>Items</CardTitle>
                  <Button type="button" onClick={handleAddItem} variant="outline" size="sm">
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
                    {items.map((item, index) => (
                      <ItemRow
                        key={item.id || item.tempId || `item-${index}`}
                        item={item}
                        index={index}
                        onUpdate={handleItemUpdate}
                        onDelete={handleItemDelete}
                      />
                    ))}
                  </TableBody>
                </Table>
                
                {/* Grand Total */}
                <div className="mt-4 pt-4 border-t">
                  <div className="flex justify-end">
                    <div className="text-lg font-semibold">
                      Total: £{totalAmount}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </form>
        </Form>
      ) : (
        <div className="space-y-6">
          {/* View mode content */}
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
                  <p><strong>Name:</strong> {requisition.supplier.name}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Items in view mode */}
          <Card>
            <CardHeader>
              <CardTitle>Items ({rawItems.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Unit Price</TableHead>
                    <TableHead>Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rawItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>{item.description}</TableCell>
                      <TableCell>{item.quantity}</TableCell>
                      <TableCell>{item.unit}</TableCell>
                      <TableCell>£{parseFloat(item.unitPrice?.toString() || "0").toFixed(2)}</TableCell>
                      <TableCell>£{item.totalPrice}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="mt-4 pt-4 border-t">
                <div className="flex justify-end">
                  <div className="text-lg font-semibold">
                    Total: £{requisition.totalAmount}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}