import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Requisition, Project, Supplier, RequisitionItem } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Edit2, Save, X, Plus, Trash2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { StatusBadge } from "@/components/ui/status-badge";

// Smart caching for form data
const formDataCache = new Map<number, FormData>();
const itemsCache = new Map<number, ItemData[]>();

interface RequisitionViewEditUltraOptimizedProps {
  requisitionId: number;
  onClose: () => void;
  allowEdit?: boolean;
}

interface FormData {
  projectId: number;
  supplierId: number;
  requestDate: string;
  deliveryDate: string;
  deliveryAddress: string;
  deliveryInstructions: string;
}

interface ItemData {
  id?: number;
  tempId?: number;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

// Ultra-optimized item row with no animations or hover effects
const ItemRow = React.memo(({ 
  item, 
  index, 
  onUpdate, 
  onDelete 
}: { 
  item: ItemData; 
  index: number; 
  onUpdate: (index: number, field: keyof ItemData, value: any) => void;
  onDelete: (index: number) => void;
}) => {
  const totalPrice = (item.quantity || 0) * (item.unitPrice || 0);
  
  return (
    <TableRow>
      <TableCell>
        <Input 
          value={item.description || ""} 
          onChange={(e) => onUpdate(index, 'description', e.target.value)}
          placeholder="Item description"
          className="border-gray-300 focus:border-blue-500 focus:ring-0"
        />
      </TableCell>
      <TableCell>
        <Input 
          type="number" 
          step="0.001"
          value={item.quantity || 0}
          onChange={(e) => onUpdate(index, 'quantity', parseFloat(e.target.value) || 0)}
          className="w-20 border-gray-300 focus:border-blue-500 focus:ring-0"
        />
      </TableCell>
      <TableCell>
        <Input 
          value={item.unit || ""} 
          onChange={(e) => onUpdate(index, 'unit', e.target.value)}
          className="w-20 border-gray-300 focus:border-blue-500 focus:ring-0" 
        />
      </TableCell>
      <TableCell>
        <Input 
          type="number"
          step="0.01"
          value={item.unitPrice || 0}
          onChange={(e) => onUpdate(index, 'unitPrice', parseFloat(e.target.value) || 0)}
          className="w-24 border-gray-300 focus:border-blue-500 focus:ring-0" 
        />
      </TableCell>
      <TableCell>
        <div className="w-24 px-3 py-2 bg-gray-50 border border-gray-300 rounded text-sm">
          £{totalPrice.toFixed(2)}
        </div>
      </TableCell>
      <TableCell>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onDelete(index)}
          className="text-red-600 border-0 shadow-none p-1"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </TableCell>
    </TableRow>
  );
});

ItemRow.displayName = "ItemRow";

export default function RequisitionViewEditUltraOptimized({ 
  requisitionId, 
  onClose, 
  allowEdit = false 
}: RequisitionViewEditUltraOptimizedProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [items, setItems] = useState<ItemData[]>([]);
  const [formData, setFormData] = useState<FormData>({
    projectId: 0,
    supplierId: 0,
    requestDate: "",
    deliveryDate: "",
    deliveryAddress: "",
    deliveryInstructions: ""
  });
  const { toast } = useToast();
  const cacheTimeoutRef = useRef<NodeJS.Timeout>();

  // Save to cache with debounce
  const saveToCache = useCallback((reqId: number, form: FormData, itemList: ItemData[]) => {
    if (cacheTimeoutRef.current) {
      clearTimeout(cacheTimeoutRef.current);
    }
    
    cacheTimeoutRef.current = setTimeout(() => {
      formDataCache.set(reqId, { ...form });
      itemsCache.set(reqId, [...itemList]);
    }, 500);
  }, []);

  // Load from cache
  const loadFromCache = useCallback((reqId: number) => {
    const cachedForm = formDataCache.get(reqId);
    const cachedItems = itemsCache.get(reqId);
    
    if (cachedForm && cachedItems) {
      setFormData(cachedForm);
      setItems(cachedItems);
      return true;
    }
    return false;
  }, []);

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

  // Fetch projects and suppliers only when editing
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
    enabled: isEditing,
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    enabled: isEditing,
  });

  // Pre-sorted data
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

  // Initialize data with smart caching
  useEffect(() => {
    if (requisition && !loadFromCache(requisitionId)) {
      const newFormData = {
        projectId: requisition.projectId,
        supplierId: requisition.supplierId ?? 0,
        requestDate: requisition.requestDate,
        deliveryDate: requisition.deliveryDate,
        deliveryAddress: requisition.deliveryAddress,
        deliveryInstructions: requisition.deliveryInstructions || ""
      };
      setFormData(newFormData);
    }
  }, [requisition, requisitionId, loadFromCache]);

  useEffect(() => {
    if (rawItems.length > 0 && !itemsCache.has(requisitionId)) {
      const formattedItems = rawItems.map(item => ({
        id: item.id,
        description: item.description,
        quantity: parseFloat(item.quantity?.toString() || "0"),
        unit: item.unit,
        unitPrice: parseFloat(item.unitPrice?.toString() || "0")
      }));
      setItems(formattedItems);
    }
  }, [rawItems, requisitionId]);

  // Calculate total - memoized
  const totalAmount = useMemo(() => {
    return items.reduce((sum, item) => {
      return sum + ((item.quantity || 0) * (item.unitPrice || 0));
    }, 0);
  }, [items]);

  // Form data handlers with caching
  const updateFormField = useCallback((field: keyof FormData, value: any) => {
    setFormData(prev => {
      const newData = { ...prev, [field]: value };
      saveToCache(requisitionId, newData, items);
      return newData;
    });
  }, [requisitionId, items, saveToCache]);

  // Item handlers with caching
  const handleItemUpdate = useCallback((index: number, field: keyof ItemData, value: any) => {
    setItems(prev => {
      const newItems = [...prev];
      newItems[index] = { ...newItems[index], [field]: value };
      saveToCache(requisitionId, formData, newItems);
      return newItems;
    });
  }, [requisitionId, formData, saveToCache]);

  const handleItemDelete = useCallback((index: number) => {
    setItems(prev => {
      const newItems = prev.filter((_, i) => i !== index);
      saveToCache(requisitionId, formData, newItems);
      return newItems;
    });
  }, [requisitionId, formData, saveToCache]);

  const handleAddItem = useCallback(() => {
    const newItem: ItemData = {
      description: "",
      quantity: 1,
      unit: "Each",
      unitPrice: 0,
      tempId: Date.now() + Math.random()
    };
    setItems(prev => {
      const newItems = [...prev, newItem];
      saveToCache(requisitionId, formData, newItems);
      return newItems;
    });
  }, [requisitionId, formData, saveToCache]);

  // Save mutation
  const updateRequisitionMutation = useMutation({
    mutationFn: async () => {
      const updateData = {
        ...formData,
        requestedById: requisition?.requestedById,
        totalAmount: totalAmount.toFixed(2),
        items: items.map(item => ({
          ...item,
          unitPrice: item.unitPrice.toString(),
          totalPrice: (item.quantity * item.unitPrice).toFixed(2),
        })),
      };
      
      return await apiRequest('PUT', `/api/requisitions/${requisitionId}`, updateData);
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
            <Button onClick={() => setIsEditing(true)} variant="outline" className="border-gray-300 text-gray-700">
              <Edit2 className="h-4 w-4 mr-2" />
              Edit
            </Button>
          )}
          {isEditing && (
            <>
              <Button onClick={() => setIsEditing(false)} variant="outline" className="border-gray-300 text-gray-700">
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
              <Button 
                onClick={() => updateRequisitionMutation.mutate()} 
                disabled={updateRequisitionMutation.isPending}
                className="bg-blue-600 text-white border-0"
              >
                <Save className="h-4 w-4 mr-2" />
                Save
              </Button>
            </>
          )}
          <Button onClick={onClose} variant="outline" className="border-gray-300 text-gray-700">
            Close
          </Button>
        </div>
      </div>

      {isEditing ? (
        <div className="space-y-6">
          {/* Basic fields */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Project</label>
              <Select 
                value={formData.projectId.toString()} 
                onValueChange={(value) => updateFormField('projectId', parseInt(value))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent>
                  {sortedProjects.map((project) => (
                    <SelectItem key={project.id} value={project.id.toString()}>
                      {project.name} ({project.contractNumber})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium">Supplier</label>
              <Select 
                value={formData.supplierId.toString()}
                onValueChange={(value) => updateFormField('supplierId', parseInt(value))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select supplier" />
                </SelectTrigger>
                <SelectContent>
                  {sortedSuppliers.map((supplier) => (
                    <SelectItem key={supplier.id} value={supplier.id.toString()}>
                      {supplier.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Request Date</label>
              <Input 
                type="date" 
                value={formData.requestDate}
                onChange={(e) => updateFormField('requestDate', e.target.value)}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Delivery Date</label>
              <Input 
                type="date" 
                value={formData.deliveryDate}
                onChange={(e) => updateFormField('deliveryDate', e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium">Delivery Address</label>
            <Input 
              value={formData.deliveryAddress}
              onChange={(e) => updateFormField('deliveryAddress', e.target.value)}
              placeholder="Enter delivery address" 
            />
          </div>

          <div>
            <label className="text-sm font-medium">Delivery Instructions</label>
            <Textarea 
              value={formData.deliveryInstructions}
              onChange={(e) => updateFormField('deliveryInstructions', e.target.value)}
              placeholder="Enter delivery instructions" 
            />
          </div>

          {/* Items */}
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>Items ({items.length})</CardTitle>
                <Button type="button" onClick={handleAddItem} variant="outline" size="sm" className="border-blue-300 text-blue-700">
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
                    Total: £{totalAmount.toFixed(2)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          {/* View mode */}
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