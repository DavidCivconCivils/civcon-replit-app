import React, { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Requisition, Project, Supplier, RequisitionItem } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Edit2, Save, X, Plus, Trash2 } from "lucide-react";
import { LoadingSelectTrigger, LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { WorksTypeBadge } from "@/components/ui/works-type-badge";

interface RequisitionViewEditLightweightProps {
  requisitionId: number;
  onClose: () => void;
  allowEdit?: boolean;
}

interface ItemData {
  id?: number;
  tempId?: number;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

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
    queryKey: [`req-${requisitionId}`],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}`);
      return res.json();
    },
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    enabled: !!requisitionId,
  });

  const { data: rawItems = [] } = useQuery({
    queryKey: [`req-items-${requisitionId}`],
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

  useEffect(() => {
    setItems([]);
    setProjectId(0);
    setSupplierId(0);
    setRequestDate("");
    setDeliveryDate("");
    setDeliveryAddress("");
    setDeliveryInstructions("");
    setWorksType(null);
  }, [requisitionId]);

  useEffect(() => {
    if (requisition && !projectId) {
      setProjectId(requisition.projectId);
      setSupplierId(requisition.supplierId);
      setRequestDate(requisition.requestDate || "");
      setDeliveryDate(requisition.deliveryDate || "");
      setDeliveryAddress(requisition.deliveryAddress || "");
      setDeliveryInstructions(requisition.deliveryInstructions || "");
      setWorksType(requisition.worksType ?? null);
    }
  }, [requisition, projectId]);

  useEffect(() => {
    if (rawItems.length > 0) {
      setItems(rawItems.map((item: RequisitionItem) => ({
        id: item.id,
        description: item.description,
        quantity: Number(item.quantity),
        unit: item.unit,
        unitPrice: Number(item.unitPrice)
      })));
    }
  }, [rawItems]);

  const handleEdit = () => {
    if (requisition) {
      setProjectId(requisition.projectId);
      setSupplierId(requisition.supplierId);
      setRequestDate(requisition.requestDate || "");
      setDeliveryDate(requisition.deliveryDate || "");
      setDeliveryAddress(requisition.deliveryAddress || "");
      setDeliveryInstructions(requisition.deliveryInstructions || "");
      setWorksType(requisition.worksType ?? null);
      setItems(rawItems.map((item: RequisitionItem) => ({
        id: item.id,
        description: item.description,
        quantity: Number(item.quantity),
        unit: item.unit,
        unitPrice: Number(item.unitPrice)
      })));
    }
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
      quantity: 1,
      unit: "Each",
      unitPrice: 0,
      tempId: Date.now() + Math.random()
    }]);
  }, []);

  const total = items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);

  const saveMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest('PUT', `/api/requisitions/${requisitionId}`, {
        projectId,
        supplierId,
        requestedById: requisition?.requestedById,
        requestDate,
        deliveryDate,
        deliveryAddress,
        deliveryInstructions,
        deliveryMethod: requisition?.deliveryMethod || "delivered",
        totalAmount: total.toFixed(2),
        worksType,
        items: items.map(item => ({
          ...item,
          unitPrice: item.unitPrice.toString(),
          totalPrice: (item.quantity * item.unitPrice).toFixed(2),
        })),
      });
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Requisition updated successfully" });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: [`req-${requisitionId}`] });
      queryClient.invalidateQueries({ queryKey: [`req-items-${requisitionId}`] });
      setIsEditing(false);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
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
    return <div className="text-center p-8 text-neutral-textLight">Requisition not found.</div>;
  }

  return (
    <div className="print-container">
      {/* Header with buttons */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-6">
        <div className="order-2 sm:order-1">
          <h2 className="text-lg sm:text-xl font-bold text-neutral-text">Purchase Requisition</h2>
          <p className="text-sm text-neutral-textLight font-mono">{requisition.requisitionNumber}</p>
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
                <Button onClick={() => setIsEditing(false)} variant="outline" size="sm">
                  <X className="h-4 w-4 mr-1" />
                  Cancel
                </Button>
                <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} size="sm">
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
          <p className="text-xs sm:text-sm text-neutral-textLight">Project:</p>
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
          <p className="text-xs sm:text-sm text-neutral-textLight">Date:</p>
          {isEditing ? (
            <Input type="date" value={requestDate} onChange={(e) => setRequestDate(e.target.value)} className="h-9 mt-1" />
          ) : (
            <p className="text-sm sm:text-base font-medium">{formatDate(requisition.requestDate)}</p>
          )}
        </div>
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Status:</p>
          <p className="text-sm sm:text-base font-medium">
            {requisition.status === "pending" ? "Sent for Approval" :
             requisition.status === "contracts_approved" ? "Contracts Approved" :
             requisition.status === "rejected" ? "Rejected" :
             requisition.status || "Draft"}
          </p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Works Type:</p>
          <div className="mt-0.5">
            <WorksTypeBadge worksType={worksType} />
          </div>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Required By:</p>
          {isEditing ? (
            <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className="h-9 mt-1" />
          ) : (
            <p className="text-sm sm:text-base font-medium">{formatDate(requisition.deliveryDate)}</p>
          )}
        </div>
      </div>

      {/* Supplier Info */}
      <div className="bg-neutral p-3 sm:p-4 rounded-md mb-6">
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
          <p className="text-xs sm:text-sm text-neutral-textLight">No supplier selected</p>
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
            <div key={item.id || item.tempId || index} className="bg-white border border-neutral-secondary rounded-lg p-3">
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs text-neutral-textLight">#{index + 1}</span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-primary">{formatCurrency(totalPrice)}</span>
                  {isEditing && (
                    <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => deleteItem(index)}>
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
                      <p className="text-xs text-neutral-textLight mb-1">Qty</p>
                      <Input 
                        type="number" 
                        step="0.001"
                        value={item.quantity}
                        onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
                        className="text-sm h-8"
                      />
                    </div>
                    <div>
                      <p className="text-xs text-neutral-textLight mb-1">Unit</p>
                      <Input 
                        value={item.unit}
                        onChange={(e) => updateItem(index, 'unit', e.target.value)}
                        className="text-sm h-8" 
                      />
                    </div>
                    <div>
                      <p className="text-xs text-neutral-textLight mb-1">Price</p>
                      <Input 
                        type="number"
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) => updateItem(index, 'unitPrice', parseFloat(e.target.value) || 0)}
                        className="text-sm h-8"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-neutral-text mb-2 line-clamp-2">{item.description}</p>
                  <div className="flex justify-between text-xs text-neutral-textLight">
                    <span>{quantity} {item.unit}</span>
                    <span>@ {formatCurrency(unitPrice)} each</span>
                  </div>
                </>
              )}
            </div>
          );
        })}
        
        {/* Mobile Total */}
        <div className="bg-neutral-secondary/40 rounded-lg p-3 flex justify-between items-center">
          <span className="text-sm font-medium">Total Amount:</span>
          <span className="text-base font-bold">{formatCurrency(isEditing ? total : parseFloat(requisition.totalAmount))}</span>
        </div>
      </div>

      {/* Desktop Table Layout */}
      <div className="hidden sm:block overflow-x-auto mb-6">
        <table className="min-w-full divide-y divide-neutral-secondary border border-neutral-secondary rounded-md">
          <thead className="bg-neutral-secondary">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">#</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Description</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Quantity</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Unit</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Unit Price</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Total</th>
              {isEditing && <th className="px-2 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider w-10"></th>}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-neutral-secondary">
            {(isEditing ? items : rawItems).map((item: any, index: number) => {
              const quantity = Number(item.quantity) || 0;
              const unitPrice = Number(item.unitPrice) || 0;
              const totalPrice = quantity * unitPrice;
              
              return (
                <tr key={item.id || item.tempId || index}>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">{index + 1}</td>
                  <td className="px-4 py-2 text-sm text-neutral-text">
                    {isEditing ? (
                      <Input 
                        value={item.description}
                        onChange={(e) => updateItem(index, 'description', e.target.value)}
                        placeholder="Item description"
                        className="h-8"
                      />
                    ) : item.description}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">
                    {isEditing ? (
                      <Input 
                        type="number"
                        step="0.001"
                        value={item.quantity}
                        onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
                        className="w-20 h-8"
                      />
                    ) : quantity}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">
                    {isEditing ? (
                      <Input 
                        value={item.unit}
                        onChange={(e) => updateItem(index, 'unit', e.target.value)}
                        className="w-20 h-8"
                      />
                    ) : item.unit}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">
                    {isEditing ? (
                      <Input 
                        type="number"
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) => updateItem(index, 'unitPrice', parseFloat(e.target.value) || 0)}
                        className="w-24 h-8"
                      />
                    ) : formatCurrency(unitPrice)}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">{formatCurrency(totalPrice)}</td>
                  {isEditing && (
                    <td className="px-2 py-2 whitespace-nowrap">
                      <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => deleteItem(index)}>
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-neutral-secondary">
            <tr className="bg-neutral-secondary/40">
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
          <p className="text-xs sm:text-sm text-neutral-textLight">Delivery Address:</p>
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
            <p className="text-xs sm:text-sm text-neutral-textLight">Delivery Instructions:</p>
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
      <div className="border-t border-neutral-secondary pt-4">
        <p className="text-xs sm:text-sm text-neutral-textLight">Requested By:</p>
        <p className="text-sm sm:text-base font-medium">
          {requisition.user 
            ? `${requisition.user.firstName || ''} ${requisition.user.lastName || ''}`.trim() || requisition.user.email
            : requisition.requestedByName 
              ? requisition.requestedByName
              : "Unknown User"}
        </p>
        <p className="text-xs text-neutral-textLight">{formatDate(requisition.requestDate)}</p>
      </div>
    </div>
  );
}
