import React, { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Requisition, Project, Supplier, RequisitionItem } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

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

// Ultra-lightweight item row with direct DOM manipulation
const ItemRowLightweight = React.memo(({ 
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
  const total = (item.quantity || 0) * (item.unitPrice || 0);
  
  return (
    <tr style={{ height: '40px' }}>
      <td style={{ padding: '4px', width: '40%' }}>
        <input 
          value={item.description || ""} 
          onChange={(e) => onUpdate(index, 'description', e.target.value)}
          style={{ 
            width: '100%', 
            height: '32px',
            padding: '4px', 
            border: '1px solid #ccc', 
            borderRadius: '2px',
            fontSize: '14px',
            outline: 'none'
          }}
        />
      </td>
      <td style={{ padding: '4px', width: '10%' }}>
        <input 
          type="number" 
          step="0.001"
          value={item.quantity || 0}
          onChange={(e) => onUpdate(index, 'quantity', parseFloat(e.target.value) || 0)}
          style={{ 
            width: '100%', 
            height: '32px',
            padding: '4px', 
            border: '1px solid #ccc', 
            borderRadius: '2px',
            fontSize: '14px',
            outline: 'none'
          }}
        />
      </td>
      <td style={{ padding: '4px', width: '10%' }}>
        <input 
          value={item.unit || ""} 
          onChange={(e) => onUpdate(index, 'unit', e.target.value)}
          style={{ 
            width: '100%', 
            height: '32px',
            padding: '4px', 
            border: '1px solid #ccc', 
            borderRadius: '2px',
            fontSize: '14px',
            outline: 'none'
          }}
        />
      </td>
      <td style={{ padding: '4px', width: '15%' }}>
        <input 
          type="number"
          step="0.01"
          value={item.unitPrice || 0}
          onChange={(e) => onUpdate(index, 'unitPrice', parseFloat(e.target.value) || 0)}
          style={{ 
            width: '100%', 
            height: '32px',
            padding: '4px', 
            border: '1px solid #ccc', 
            borderRadius: '2px',
            fontSize: '14px',
            outline: 'none'
          }}
        />
      </td>
      <td style={{ padding: '4px', width: '15%', textAlign: 'right', fontSize: '14px' }}>
        £{total.toFixed(2)}
      </td>
      <td style={{ padding: '4px', width: '10%', textAlign: 'center' }}>
        <button
          onClick={() => onDelete(index)}
          style={{
            width: '32px',
            height: '32px',
            backgroundColor: '#dc2626',
            color: 'white',
            border: 'none',
            borderRadius: '2px',
            cursor: 'pointer',
            fontSize: '12px'
          }}
        >
          ×
        </button>
      </td>
    </tr>
  );
});

ItemRowLightweight.displayName = "ItemRowLightweight";

export default function RequisitionViewEditLightweight({ 
  requisitionId, 
  onClose, 
  allowEdit = false 
}: RequisitionViewEditLightweightProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [items, setItems] = useState<ItemData[]>([]);
  const [projectId, setProjectId] = useState(0);
  const [supplierId, setSupplierId] = useState(0);
  const { toast } = useToast();

  // Fetch with minimal re-renders
  const { data: requisition, isLoading } = useQuery({
    queryKey: [`req-${requisitionId}`],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}`);
      return res.json();
    },
    staleTime: Infinity,
    enabled: !!requisitionId,
  });

  const { data: rawItems = [] } = useQuery({
    queryKey: [`req-items-${requisitionId}`],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}/items`);
      return res.json();
    },
    staleTime: Infinity,
    enabled: !!requisitionId,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-minimal'],
    enabled: isEditing,
    staleTime: Infinity,
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers-minimal'],
    enabled: isEditing,
    staleTime: Infinity,
  });

  // Initialize only once
  useEffect(() => {
    if (requisition && !projectId) {
      setProjectId(requisition.projectId);
      setSupplierId(requisition.supplierId);
    }
  }, [requisition, projectId]);

  useEffect(() => {
    if (rawItems.length > 0 && items.length === 0) {
      setItems(rawItems.map((item: RequisitionItem) => ({
        id: item.id,
        description: item.description,
        quantity: Number(item.quantity),
        unit: item.unit,
        unitPrice: Number(item.unitPrice)
      })));
    }
  }, [rawItems, items.length]);

  // Optimized handlers with minimal state updates
  const updateItem = useCallback((index: number, field: keyof ItemData, value: any) => {
    setItems(prev => {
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
      tempId: Date.now()
    }]);
  }, []);

  const total = items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);

  const saveMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest('PUT', `/api/requisitions/${requisitionId}`, {
        projectId,
        supplierId,
        requestedById: requisition?.requestedById,
        totalAmount: total.toFixed(2),
        items: items.map(item => ({
          ...item,
          unitPrice: item.unitPrice.toString(),
          totalPrice: (item.quantity * item.unitPrice).toFixed(2),
        })),
      });
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Requisition updated" });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      setIsEditing(false);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  if (isLoading) {
    return <div style={{ padding: '20px', textAlign: 'center' }}>Loading...</div>;
  }

  if (!requisition) {
    return <div style={{ padding: '20px', textAlign: 'center' }}>Not found</div>;
  }

  const containerStyle: React.CSSProperties = {
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: '14px',
    lineHeight: '1.4',
    color: '#1f2937',
    backgroundColor: '#ffffff',
    padding: '16px',
    height: '100%',
    overflow: 'auto'
  };

  const headerStyle: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '20px',
    paddingBottom: '12px',
    borderBottom: '1px solid #e5e7eb'
  };

  const buttonStyle: React.CSSProperties = {
    padding: '8px 16px',
    margin: '0 4px',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '500'
  };

  const tableStyle: React.CSSProperties = {
    width: '100%',
    borderCollapse: 'collapse',
    marginTop: '12px'
  };

  const thStyle: React.CSSProperties = {
    padding: '8px 4px',
    backgroundColor: '#f9fafb',
    border: '1px solid #e5e7eb',
    textAlign: 'left',
    fontWeight: '600',
    fontSize: '13px'
  };

  return (
    <div style={containerStyle}>
      <div style={headerStyle}>
        <div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: '700' }}>
            {requisition.requisitionNumber}
          </h2>
          <span style={{ 
            padding: '2px 8px', 
            backgroundColor: requisition.status === 'approved' ? '#10b981' : '#f59e0b',
            color: 'white',
            borderRadius: '12px',
            fontSize: '12px'
          }}>
            {requisition.status}
          </span>
        </div>
        <div>
          {allowEdit && !isEditing && (
            <button 
              onClick={() => setIsEditing(true)}
              style={{ ...buttonStyle, backgroundColor: '#3b82f6', color: 'white' }}
            >
              Edit
            </button>
          )}
          {isEditing && (
            <>
              <button 
                onClick={() => setIsEditing(false)}
                style={{ ...buttonStyle, backgroundColor: '#6b7280', color: 'white' }}
              >
                Cancel
              </button>
              <button 
                onClick={() => saveMutation.mutate()}
                style={{ ...buttonStyle, backgroundColor: '#10b981', color: 'white' }}
                disabled={saveMutation.isPending}
              >
                Save
              </button>
            </>
          )}
          <button 
            onClick={onClose}
            style={{ ...buttonStyle, backgroundColor: '#e5e7eb', color: '#374151' }}
          >
            Close
          </button>
        </div>
      </div>

      {isEditing ? (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '4px', fontWeight: '500' }}>Project</label>
              <select 
                value={projectId} 
                onChange={(e) => setProjectId(Number(e.target.value))}
                style={{ width: '100%', padding: '8px', border: '1px solid #d1d5db', borderRadius: '4px' }}
              >
                {projects.map((p: Project) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '4px', fontWeight: '500' }}>Supplier</label>
              <select 
                value={supplierId}
                onChange={(e) => setSupplierId(Number(e.target.value))}
                style={{ width: '100%', padding: '8px', border: '1px solid #d1d5db', borderRadius: '4px' }}
              >
                {suppliers.map((s: Supplier) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>Items ({items.length})</h3>
              <button 
                onClick={addItem}
                style={{ ...buttonStyle, backgroundColor: '#3b82f6', color: 'white' }}
              >
                Add Item
              </button>
            </div>
            
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Description</th>
                  <th style={thStyle}>Qty</th>
                  <th style={thStyle}>Unit</th>
                  <th style={thStyle}>Price</th>
                  <th style={thStyle}>Total</th>
                  <th style={thStyle}></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <ItemRowLightweight
                    key={item.id || item.tempId || index}
                    item={item}
                    index={index}
                    onUpdate={updateItem}
                    onDelete={deleteItem}
                  />
                ))}
              </tbody>
            </table>
            
            <div style={{ 
              marginTop: '12px', 
              paddingTop: '12px', 
              borderTop: '1px solid #e5e7eb',
              textAlign: 'right'
            }}>
              <strong style={{ fontSize: '16px' }}>Total: £{total.toFixed(2)}</strong>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
            <div style={{ border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px' }}>
              <h3 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600' }}>Project</h3>
              <p style={{ margin: 0 }}>{requisition.project?.name}</p>
            </div>
            <div style={{ border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px' }}>
              <h3 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600' }}>Supplier</h3>
              <p style={{ margin: 0 }}>{requisition.supplier?.name}</p>
            </div>
          </div>

          <div style={{ border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: '600' }}>
              Items ({rawItems.length})
            </h3>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Description</th>
                  <th style={thStyle}>Quantity</th>
                  <th style={thStyle}>Unit</th>
                  <th style={thStyle}>Unit Price</th>
                  <th style={thStyle}>Total</th>
                </tr>
              </thead>
              <tbody>
                {rawItems.map((item: RequisitionItem) => (
                  <tr key={item.id} style={{ height: '36px' }}>
                    <td style={{ padding: '4px', border: '1px solid #e5e7eb' }}>{item.description}</td>
                    <td style={{ padding: '4px', border: '1px solid #e5e7eb' }}>{item.quantity}</td>
                    <td style={{ padding: '4px', border: '1px solid #e5e7eb' }}>{item.unit}</td>
                    <td style={{ padding: '4px', border: '1px solid #e5e7eb' }}>£{Number(item.unitPrice).toFixed(2)}</td>
                    <td style={{ padding: '4px', border: '1px solid #e5e7eb' }}>£{item.totalPrice}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ 
              marginTop: '12px', 
              paddingTop: '12px', 
              borderTop: '1px solid #e5e7eb',
              textAlign: 'right'
            }}>
              <strong style={{ fontSize: '16px' }}>Total: £{requisition.totalAmount}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}