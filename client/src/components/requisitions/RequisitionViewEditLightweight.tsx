import React, { useState, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Project, Supplier, RequisitionItem } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Edit2, Save, X, Plus, Trash2 } from "lucide-react";
import { LoadingSelectTrigger } from "@/components/ui/loading-skeletons";
import { WorksTypeBadge } from "@/components/ui/works-type-badge";
import { getApiErrorMessage } from "./requisitionHelpers";

interface RequisitionViewEditLightweightProps {
  requisitionId: number;
  onClose: () => void;
  allowEdit?: boolean;
}

// Numbers are kept as the raw input text while editing so clearing a field
// doesn't snap it to 0.
interface ItemData {
  id?: number;
  tempId?: number;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Sent for Approval",
  contracts_approved: "Contracts Approved",
  financial_controller_approved: "Financial Controller Approved",
  approved: "Approved",
  processed: "Processed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const toNumber = (value: string | number) => {
  const n = typeof value === "number" ? value : parseFloat(value);
  return Number.isFinite(n) ? n : 0;
};

const dateOnly = (value: string | null | undefined) => (value || "").slice(0, 10);

export default function RequisitionViewEditLightweight({ 
  requisitionId, 
  onClose, 
  allowEdit = false 
}: RequisitionViewEditLightweightProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [items, setItems] = useState<ItemData[]>([]);
  const [projectId, setProjectId] = useState(0);
  const [supplierId, setSupplierId] = useState(0);
  const [requestDate, setRequestDate] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [worksType, setWorksType] = useState<string | null>(null);
  const { toast } = useToast();

  const { data: requisition, isLoading } = useQuery({
    queryKey: ['/api/requisitions', requisitionId],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}`);
      return res.json();
    },
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    enabled: !!requisitionId,
  });

  const { data: rawItems = [] } = useQuery({
    queryKey: ['/api/requisitions', requisitionId, 'items'],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}/items`);
      return res.json();
    },
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    enabled: !!requisitionId,
  });

  const { data: projects = [], isLoading: isLoadingProjects } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
    enabled: isEditing,
  });

  const { data: suppliers = [], isLoading: isLoadingSuppliers } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    enabled: isEditing,
  });

  const sortedProjects = React.useMemo(() => {
    return [...projects].sort((a, b) => {
      const aNum = parseInt(a.contractNumber?.replace(/\D/g, '') || '0');
      const bNum = parseInt(b.contractNumber?.replace(/\D/g, '') || '0');
      return aNum - bNum;
    });
  }, [projects]);

  const sortedSuppliers = React.useMemo(() => {
    return [...suppliers].sort((a, b) => a.name.localeCompare(b.name));
  }, [suppliers]);

  // Edit state is initialised only when editing starts, so background refetches
  // never overwrite changes in progress.
  const handleEdit = () => {
    if (!requisition) return;
    setProjectId(requisition.projectId);
    setSupplierId(requisition.supplierId);
    setRequestDate(dateOnly(requisition.requestDate));
    setDeliveryDate(dateOnly(requisition.deliveryDate));
    setDeliveryAddress(requisition.deliveryAddress || "");
    setDeliveryInstructions(requisition.deliveryInstructions || "");
    setWorksType(requisition.worksType ?? null);
    setItems(rawItems.map((item: RequisitionItem) => ({
      id: item.id,
      description: item.description,
      quantity: String(item.quantity),
      unit: item.unit,
      unitPrice: String(item.unitPrice)
    })));
    setIsEditing(true);
  };

  const updateItem = useCallback((index: number, field: keyof ItemData, value: any) => {
    setItems(prev => {
      if (prev[index] && prev[index][field] === value) return prev;
      const newItems = [...prev];
      newItems[index] = { ...newItems[index], [field]: value };
      return newItems;
    });
  }, []);

  const deleteItem = useCallback((index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index));
  }, []);

  const addItem = useCallback(() => {
    setItems(prev => [...prev, {
      description: "",
      quantity: "1",
      unit: "Each",
      unitPrice: "0",
      tempId: Date.now() + Math.random()
    }]);
  }, []);

  const total = items.reduce((sum, item) => sum + toNumber(item.quantity) * toNumber(item.unitPrice), 0);

  const validate = (): string | null => {
    if (!projectId) return "Please select a project.";
    if (items.length === 0) return "At least one item is required.";
    for (const [i, item] of items.entries()) {
      if (!item.description.trim()) return `Item ${i + 1}: description is required.`;
      if (!item.unit.trim()) return `Item ${i + 1}: unit is required.`;
      if (!(toNumber(item.quantity) > 0)) return `Item ${i + 1}: quantity must be greater than 0.`;
      if (item.unitPrice.trim() === "" || toNumber(item.unitPrice) < 0) return `Item ${i + 1}: unit price must be 0 or more.`;
    }
    if (!requestDate || !deliveryDate) return "Request and delivery dates are required.";
    if (deliveryDate < requestDate) return "Delivery date cannot be before the request date.";
    return null;
  };

  const handleSave = () => {
    const error = validate();
    if (error) {
      toast({ title: "Please fix the requisition", description: error, variant: "destructive" });
      return;
    }
    saveMutation.mutate();
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest('PUT', `/api/requisitions/${requisitionId}`, {
        projectId,
        supplierId,
        requestDate,
        deliveryDate,
        deliveryAddress,
        deliveryInstructions,
        deliveryMethod: requisition?.deliveryMethod || "delivered",
        totalAmount: total.toFixed(2),
        worksType,
        items: items.map(({ tempId, ...item }) => ({
          ...item,
          quantity: toNumber(item.quantity),
          unitPrice: toNumber(item.unitPrice).toString(),
          totalPrice: (toNumber(item.quantity) * toNumber(item.unitPrice)).toFixed(2),
        })),
      });
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Requisition updated successfully" });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      setIsEditing(false);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: getApiErrorMessage(error, "Failed to update requisition"), variant: "destructive" });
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
    return <div className="text-center p-8 text-muted-foreground">Requisition not found.</div>;
  }

  return (
    <div className="print-container">
      {/* Header with buttons */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-6">
        <div className="order-2 sm:order-1">
          <h2 className="text-lg sm:text-xl font-bold text-foreground">Purchase Requisition</h2>
          <p className="text-sm text-muted-foreground font-mono">{requisition.requisitionNumber}</p>
          {isEditing && (
            <span className="inline-block mt-1 px-2 py-0.5 bg-blue-100 text-blue-800 text-xs rounded">Editing</span>
          )}
        </div>
        <div className="order-1 sm:order-2 flex items-center gap-2">
          <img src="/Civcon Civils Logo.png" alt="Civcon Logo" className="h-10 sm:h-12 object-contain" />
          <div className="flex gap-2 ml-4">
            {allowEdit && !isEditing && (
              <Button onClick={handleEdit} variant="default" size="sm">
                <Edit2 className="h-4 w-4 mr-1" />
                Edit
              </Button>
            )}
            {isEditing && (
              <>
                <Button onClick={() => setIsEditing(false)} variant="outline" size="sm" disabled={saveMutation.isPending}>
                  <X className="h-4 w-4 mr-1" />
                  Cancel
                </Button>
                <Button onClick={handleSave} disabled={saveMutation.isPending} size="sm">
                  <Save className="h-4 w-4 mr-1" />
                  {saveMutation.isPending ? "Saving..." : "Save"}
                </Button>
              </>
            )}
            <Button onClick={onClose} variant="outline" size="sm">Close</Button>
          </div>
        </div>
      </div>

      {/* Project & Date Info Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-6">
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Project:</p>
          {isEditing ? (
            isLoadingProjects ? (
              <LoadingSelectTrigger className="mt-1" />
            ) : (
              <Select onValueChange={(value) => setProjectId(parseInt(value))} value={projectId?.toString()}>
                <SelectTrigger className="h-9 mt-1">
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
            )
          ) : (
            <p className="text-sm sm:text-base font-medium">
              {requisition.project?.name} ({requisition.project?.contractNumber})
            </p>
          )}
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Date:</p>
          {isEditing ? (
            <Input type="date" value={requestDate} onChange={(e) => setRequestDate(e.target.value)} className="h-9 mt-1" />
          ) : (
            <p className="text-sm sm:text-base font-medium">{formatDate(requisition.requestDate)}</p>
          )}
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Status:</p>
          <p className="text-sm sm:text-base font-medium">
            {STATUS_LABELS[requisition.status] ?? (requisition.status || "Draft")}
          </p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Works Type:</p>
          <div className="mt-0.5">
            <WorksTypeBadge worksType={isEditing ? worksType : requisition.worksType} />
          </div>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Required By:</p>
          {isEditing ? (
            <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className="h-9 mt-1" />
          ) : (
            <p className="text-sm sm:text-base font-medium">{formatDate(requisition.deliveryDate)}</p>
          )}
        </div>
      </div>

      {/* Supplier Info */}
      <div className="bg-background p-3 sm:p-4 rounded-md mb-6">
        <h4 className="text-sm sm:text-base font-medium mb-2">Supplier Information</h4>
        {isEditing ? (
          isLoadingSuppliers ? (
            <LoadingSelectTrigger />
          ) : (
            <Select onValueChange={(value) => setSupplierId(parseInt(value))} value={supplierId?.toString()}>
              <SelectTrigger className="h-9">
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
          )
        ) : requisition.supplier ? (
          <>
            {requisition.depot ? (
              <>
                <p className="text-sm sm:text-base font-medium">{requisition.supplier.name} - {requisition.depot.name}</p>
                <p className="text-xs text-blue-600 mb-1">(Depot Location)</p>
                {requisition.depot.address && <p className="text-xs sm:text-sm">{requisition.depot.address}</p>}
                {requisition.depot.email && <p className="text-xs sm:text-sm text-primary break-all">{requisition.depot.email}</p>}
              </>
            ) : (
              <>
                <p className="text-sm sm:text-base font-medium">{requisition.supplier.name}</p>
                {requisition.supplier.address && <p className="text-xs sm:text-sm">{requisition.supplier.address}</p>}
                {requisition.supplier.email && <p className="text-xs sm:text-sm text-primary break-all">{requisition.supplier.email}</p>}
              </>
            )}
          </>
        ) : (
          <p className="text-xs sm:text-sm text-muted-foreground">No supplier selected</p>
        )}
      </div>

      {/* Items Summary */}
      <div className="flex justify-between items-center mb-2">
        <h4 className="text-sm sm:text-base font-medium">Items Summary</h4>
        {isEditing && (
          <Button type="button" onClick={addItem} variant="outline" size="sm" className="h-8">
            <Plus className="h-4 w-4 mr-1" />
            Add Item
          </Button>
        )}
      </div>

      {/* Mobile Card Layout */}
      <div className="block sm:hidden space-y-3 mb-6">
        {(isEditing ? items : rawItems).map((item: any, index: number) => {
          const quantity = Number(item.quantity) || 0;
          const unitPrice = Number(item.unitPrice) || 0;
          const totalPrice = quantity * unitPrice;
          
          return (
            <div key={item.id || item.tempId || index} className="bg-card border border-border rounded-lg p-3">
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs text-muted-foreground">#{index + 1}</span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-primary">{formatCurrency(totalPrice)}</span>
                  {isEditing && (
                    <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => deleteItem(index)} aria-label={`Remove item ${index + 1}`}>
                      <Trash2 className="h-3 w-3 text-red-500" />
                    </Button>
                  )}
                </div>
              </div>
              {isEditing ? (
                <>
                  <Input 
                    value={item.description} 
                    onChange={(e) => updateItem(index, 'description', e.target.value)}
                    placeholder="Item description" 
                    className="mb-2 text-sm" 
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Qty</p>
                      <Input 
                        type="number" 
                        step="0.001"
                        min="0.001"
                        aria-label={`Item ${index + 1} quantity`}
                        value={item.quantity}
                        onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                        className="text-sm h-8"
                      />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Unit</p>
                      <Input 
                        value={item.unit}
                        onChange={(e) => updateItem(index, 'unit', e.target.value)}
                        className="text-sm h-8" 
                      />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Price</p>
                      <Input 
                        type="number"
                        step="0.01"
                        min="0"
                        aria-label={`Item ${index + 1} unit price`}
                        value={item.unitPrice}
                        onChange={(e) => updateItem(index, 'unitPrice', e.target.value)}
                        className="text-sm h-8"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-foreground mb-2 line-clamp-2">{item.description}</p>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{quantity} {item.unit}</span>
                    <span>@ {formatCurrency(unitPrice)} each</span>
                  </div>
                </>
              )}
            </div>
          );
        })}
        
        {/* Mobile Total */}
        <div className="bg-muted/40 rounded-lg p-3 flex justify-between items-center">
          <span className="text-sm font-medium">Total Amount:</span>
          <span className="text-base font-bold">{formatCurrency(isEditing ? total : parseFloat(requisition.totalAmount))}</span>
        </div>
      </div>

      {/* Desktop Table Layout */}
      <div className="hidden sm:block overflow-x-auto mb-6">
        <table className="min-w-full divide-y divide-border border border-border rounded-md">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">#</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Description</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Quantity</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Unit</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Unit Price</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Total</th>
              {isEditing && <th className="px-2 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider w-10"></th>}
            </tr>
          </thead>
          <tbody className="bg-card divide-y divide-border">
            {(isEditing ? items : rawItems).map((item: any, index: number) => {
              const quantity = Number(item.quantity) || 0;
              const unitPrice = Number(item.unitPrice) || 0;
              const totalPrice = quantity * unitPrice;
              
              return (
                <tr key={item.id || item.tempId || index}>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">{index + 1}</td>
                  <td className="px-4 py-2 text-sm text-foreground">
                    {isEditing ? (
                      <Input 
                        value={item.description}
                        onChange={(e) => updateItem(index, 'description', e.target.value)}
                        placeholder="Item description"
                        className="h-8"
                      />
                    ) : item.description}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">
                    {isEditing ? (
                      <Input 
                        type="number"
                        step="0.001"
                        min="0.001"
                        aria-label={`Item ${index + 1} quantity`}
                        value={item.quantity}
                        onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                        className="w-20 h-8"
                      />
                    ) : quantity}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">
                    {isEditing ? (
                      <Input 
                        value={item.unit}
                        onChange={(e) => updateItem(index, 'unit', e.target.value)}
                        className="w-20 h-8"
                      />
                    ) : item.unit}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">
                    {isEditing ? (
                      <Input 
                        type="number"
                        step="0.01"
                        min="0"
                        aria-label={`Item ${index + 1} unit price`}
                        value={item.unitPrice}
                        onChange={(e) => updateItem(index, 'unitPrice', e.target.value)}
                        className="w-24 h-8"
                      />
                    ) : formatCurrency(unitPrice)}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">{formatCurrency(totalPrice)}</td>
                  {isEditing && (
                    <td className="px-2 py-2 whitespace-nowrap">
                      <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => deleteItem(index)} aria-label={`Remove item ${index + 1}`}>
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-muted">
            <tr className="bg-muted/40">
              <td colSpan={5} className="px-4 py-2 text-sm font-medium text-right">Total Amount:</td>
              <td colSpan={isEditing ? 2 : 1} className="px-4 py-2 text-sm font-bold">
                {formatCurrency(isEditing ? total : parseFloat(requisition.totalAmount))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Delivery Info */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 mb-6">
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Delivery Address:</p>
          {isEditing ? (
            <Textarea 
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Enter delivery address"
              className="mt-1 min-h-[60px]"
            />
          ) : (
            <p className="text-sm sm:text-base font-medium">{requisition.deliveryAddress || "N/A"}</p>
          )}
        </div>
        {(isEditing || requisition.deliveryInstructions) && (
          <div>
            <p className="text-xs sm:text-sm text-muted-foreground">Delivery Instructions:</p>
            {isEditing ? (
              <Textarea 
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="Enter delivery instructions (optional)"
                className="mt-1 min-h-[60px]"
              />
            ) : (
              <p className="text-sm sm:text-base font-medium">{requisition.deliveryInstructions}</p>
            )}
          </div>
        )}
      </div>

      {/* Signature Section */}
      <div className="border-t border-border pt-4">
        <p className="text-xs sm:text-sm text-muted-foreground">Requested By:</p>
        <p className="text-sm sm:text-base font-medium">
          {requisition.user 
            ? `${requisition.user.firstName || ''} ${requisition.user.lastName || ''}`.trim() || requisition.user.email
            : requisition.requestedByName 
              ? requisition.requestedByName
              : "Unknown User"}
        </p>
        <p className="text-xs text-muted-foreground">{formatDate(requisition.requestDate)}</p>
      </div>
    </div>
  );
}
