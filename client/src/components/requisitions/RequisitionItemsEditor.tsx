import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2 } from "lucide-react";
import type { LineCoding } from "@/lib/qbLineCoding";

// Numbers are kept as the raw input text while editing so clearing a field
// doesn't snap it to 0.
export interface ItemData extends LineCoding {
  id?: number;
  tempId?: number;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
}

interface RequisitionItemsEditorProps {
  isEditing: boolean;
  items: ItemData[];
  rawItems: any[];
  total: number;
  savedTotalAmount: string;
  addItem: () => void;
  updateItem: (index: number, field: keyof ItemData, value: any) => void;
  deleteItem: (index: number) => void;
}

export function RequisitionItemsEditor({
  isEditing,
  items,
  rawItems,
  total,
  savedTotalAmount,
  addItem,
  updateItem,
  deleteItem,
}: RequisitionItemsEditorProps) {
  return (
    <>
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
                        step="any"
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
          <span className="text-base font-bold">{formatCurrency(isEditing ? total : parseFloat(savedTotalAmount))}</span>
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
                        step="any"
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
                {formatCurrency(isEditing ? total : parseFloat(savedTotalAmount))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
