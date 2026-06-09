import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Requisition, Project, Supplier, RequisitionItem } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface RequisitionViewEditMinimalProps {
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

// Minimal item row with zero animations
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
    <tr>
      <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>
        <input 
          value={item.description || ""} 
          onChange={(e) => onUpdate(index, 'description', e.target.value)}
          placeholder="Item description"
          style={{ 
            width: '100%', 
            padding: '6px', 
            border: '1px solid #d1d5db', 
            borderRadius: '4px',
            outline: 'none'
          }}
        />
      </td>
      <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>
        <input 
          type="number" 
          step="0.001"
          value={item.quantity || 0}
          onChange={(e) => onUpdate(index, 'quantity', parseFloat(e.target.value) || 0)}
          style={{ 
            width: '80px', 
            padding: '6px', 
            border: '1px solid #d1d5db', 
            borderRadius: '4px',
            outline: 'none'
          }}
        />
      </td>
      <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>
        <input 
          value={item.unit || ""} 
          onChange={(e) => onUpdate(index, 'unit', e.target.value)}
          style={{ 
            width: '80px', 
            padding: '6px', 
            border: '1px solid #d1d5db', 
            borderRadius: '4px',
            outline: 'none'
          }}
        />
      </td>
      <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>
        <input 
          type="number"
          step="0.01"
          value={item.unitPrice || 0}
          onChange={(e) => onUpdate(index, 'unitPrice', parseFloat(e.target.value) || 0)}
          style={{ 
            width: '96px', 
            padding: '6px', 
            border: '1px solid #d1d5db', 
            borderRadius: '4px',
            outline: 'none'
          }}
        />
      </td>
      <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>
        <div style={{ 
          width: '96px', 
          padding: '6px', 
          backgroundColor: '#f9fafb', 
          border: '1px solid #d1d5db', 
          borderRadius: '4px',
          fontSize: '14px'
        }}>
          £{totalPrice.toFixed(2)}
        </div>
      </td>
      <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>
        <button
          type="button"
          onClick={() => onDelete(index)}
          style={{
            padding: '4px 8px',
            backgroundColor: '#ef4444',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '12px'
          }}
        >
          Delete
        </button>
      </td>
    </tr>
  );
});

ItemRow.displayName = "ItemRow";

export default function RequisitionViewEditMinimal({ 
  requisitionId, 
  onClose, 
  allowEdit = false 
}: RequisitionViewEditMinimalProps) {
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

  // Fetch requisition details with stale time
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
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch requisition items with stale time
  const { data: rawItems = [] } = useQuery<RequisitionItem[]>({
    queryKey: ['/api/requisitions', requisitionId, 'items'],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}/items`);
      return res.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch projects and suppliers only when editing with stale time
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
    enabled: isEditing,
    staleTime: 10 * 60 * 1000, // 10 minutes
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    enabled: isEditing,
    staleTime: 10 * 60 * 1000, // 10 minutes
  });

  // Initialize data
  useEffect(() => {
    if (requisition) {
      setFormData({
        projectId: requisition.projectId,
        supplierId: requisition.supplierId ?? 0,
        requestDate: requisition.requestDate,
        deliveryDate: requisition.deliveryDate,
        deliveryAddress: requisition.deliveryAddress,
        deliveryInstructions: requisition.deliveryInstructions || ""
      });
    }
  }, [requisition]);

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
    }, 0);
  }, [items]);

  // Form handlers
  const updateFormField = useCallback((field: keyof FormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  }, []);

  // Item handlers
  const handleItemUpdate = useCallback((index: number, field: keyof ItemData, value: any) => {
    setItems(prev => {
      const newItems = [...prev];
      newItems[index] = { ...newItems[index], [field]: value };
      return newItems;
    });
  }, []);

  const handleItemDelete = useCallback((index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index));
  }, []);

  const handleAddItem = useCallback(() => {
    const newItem: ItemData = {
      description: "",
      quantity: 1,
      unit: "Each",
      unitPrice: 0,
      tempId: Date.now() + Math.random()
    };
    setItems(prev => [...prev, newItem]);
  }, []);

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
      <div style={{ padding: '32px', textAlign: 'center' }}>
        <div>Loading...</div>
      </div>
    );
  }

  if (!requisition) {
    return (
      <div style={{ padding: '32px', textAlign: 'center' }}>
        <p>Requisition not found.</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '24px', fontFamily: 'system-ui, sans-serif' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 'bold', margin: '0 0 8px 0' }}>{requisition.requisitionNumber}</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>Status:</span>
            <span style={{ 
              padding: '4px 8px', 
              backgroundColor: requisition.status === 'approved' ? '#10b981' : requisition.status === 'pending' ? '#f59e0b' : '#ef4444',
              color: 'white',
              borderRadius: '4px',
              fontSize: '12px'
            }}>
              {requisition.status}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {allowEdit && !isEditing && (
            <button 
              onClick={() => setIsEditing(true)}
              style={{
                padding: '8px 16px',
                backgroundColor: '#3b82f6',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Edit
            </button>
          )}
          {isEditing && (
            <>
              <button 
                onClick={() => setIsEditing(false)}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#6b7280',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button 
                onClick={() => updateRequisitionMutation.mutate()} 
                disabled={updateRequisitionMutation.isPending}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#10b981',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Save
              </button>
            </>
          )}
          <button 
            onClick={onClose}
            style={{
              padding: '8px 16px',
              backgroundColor: '#e5e7eb',
              color: '#374151',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            Close
          </button>
        </div>
      </div>

      {isEditing ? (
        <div style={{ display: 'grid', gap: '24px' }}>
          {/* Basic fields */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '4px', fontSize: '14px', fontWeight: '500' }}>Project</label>
              <select 
                value={formData.projectId} 
                onChange={(e) => updateFormField('projectId', parseInt(e.target.value))}
                style={{
                  width: '100%',
                  padding: '8px',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  outline: 'none'
                }}
              >
                <option value={0}>Select project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name} ({project.contractNumber})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '4px', fontSize: '14px', fontWeight: '500' }}>Supplier</label>
              <select 
                value={formData.supplierId}
                onChange={(e) => updateFormField('supplierId', parseInt(e.target.value))}
                style={{
                  width: '100%',
                  padding: '8px',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  outline: 'none'
                }}
              >
                <option value={0}>Select supplier</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Items */}
          <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600' }}>Items ({items.length})</h3>
              <button 
                type="button" 
                onClick={handleAddItem}
                style={{
                  padding: '6px 12px',
                  backgroundColor: '#3b82f6',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                Add Item
              </button>
            </div>
            
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#f9fafb' }}>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Description</th>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Qty</th>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Unit</th>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Unit Price</th>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Total</th>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <ItemRow
                    key={item.id || item.tempId || `item-${index}`}
                    item={item}
                    index={index}
                    onUpdate={handleItemUpdate}
                    onDelete={handleItemDelete}
                  />
                ))}
              </tbody>
            </table>
            
            {/* Grand Total */}
            <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #e5e7eb' }}>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <div style={{ fontSize: '18px', fontWeight: '600' }}>
                  Total: £{totalAmount.toFixed(2)}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '24px' }}>
          {/* View mode */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '16px' }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: '600' }}>Project Details</h3>
              <div style={{ display: 'grid', gap: '8px' }}>
                <p style={{ margin: 0 }}><strong>Name:</strong> {requisition.project.name}</p>
                <p style={{ margin: 0 }}><strong>Contract:</strong> {requisition.project.contractNumber}</p>
              </div>
            </div>

            <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '16px' }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: '600' }}>Supplier Details</h3>
              <div style={{ display: 'grid', gap: '8px' }}>
                <p style={{ margin: 0 }}><strong>Name:</strong> {requisition.supplier.name}</p>
              </div>
            </div>
          </div>

          {/* Items in view mode */}
          <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '16px' }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: '600' }}>Items ({rawItems.length})</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#f9fafb' }}>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Description</th>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Quantity</th>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Unit</th>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Unit Price</th>
                  <th style={{ padding: '8px', border: '1px solid #e5e7eb', textAlign: 'left' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {rawItems.map((item) => (
                  <tr key={item.id}>
                    <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>{item.description}</td>
                    <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>{item.quantity}</td>
                    <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>{item.unit}</td>
                    <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>£{parseFloat(item.unitPrice?.toString() || "0").toFixed(2)}</td>
                    <td style={{ padding: '8px', border: '1px solid #e5e7eb' }}>£{item.totalPrice}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #e5e7eb' }}>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <div style={{ fontSize: '18px', fontWeight: '600' }}>
                  Total: £{requisition.totalAmount}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}