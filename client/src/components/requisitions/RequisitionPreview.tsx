import { formatCurrency, formatDate } from "@/lib/utils";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Printer, FileDown, Mail } from "lucide-react";
import { User } from "@shared/schema";

interface RequisitionPreviewProps {
  requisition: {
    requisitionNumber?: string;
    project?: {
      id: number;
      name: string;
      contractNumber: string;
    };
    supplier?: {
      id: number;
      name: string;
      address: string;
      email: string;
    };
    depot?: {
      id: number;
      name: string;
      address: string;
      email: string;
      phone?: string;
      contactPerson?: string;
    };
    projectId?: number;
    supplierId?: number;
    supplierDepotId?: number;
    requestDate: string;
    deliveryDate: string;
    deliveryAddress: string;
    deliveryInstructions?: string;
    status?: string;
    rejectionReason?: string;
    items: {
      description: string;
      quantity: number;
      unit: string;
      unitPrice: string;
      totalPrice: string;
      vatType?: string;
      vatAmount?: string;
    }[];
    totalAmount: string;
    user?: User | null;
    requestedById?: string;
    requestedByName?: string;
    terms?: boolean;
  };
  onExportPdf?: () => void;
  onPrint?: () => void;
  onEmail?: () => void;
}

export default function RequisitionPreview({ requisition, onExportPdf, onPrint, onEmail }: RequisitionPreviewProps) {
  console.log("RequisitionPreview data:", requisition);
  console.log("Items array:", requisition?.items);
  console.log("Items length:", requisition?.items?.length);
  
  // Return a loading state or null if requisition is undefined
  if (!requisition) {
    return <div className="p-4">Loading requisition details...</div>;
  }
  
  return (
    <div className="print-container">
      {/* Requisition Header */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h2 className="text-xl font-bold text-neutral-text">Purchase Requisition</h2>
          {requisition.requisitionNumber && (
            <p className="text-sm text-neutral-textLight font-mono">{requisition.requisitionNumber}</p>
          )}
        </div>
        <div className="h-16 w-48 flex items-center justify-center">
          <img src="/Civcon Civils Logo.png" alt="Civcon Logo" className="h-full object-contain" />
        </div>
      </div>
      
      {/* Project & Date Info */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div>
          <p className="text-sm text-neutral-textLight">Project:</p>
          <p className="font-medium">
            {requisition.project 
              ? `${requisition.project.name} (${requisition.project.contractNumber})` 
              : "No project specified"}
          </p>
        </div>
        <div>
          <p className="text-sm text-neutral-textLight">Date:</p>
          <p className="font-medium">{formatDate(requisition.requestDate)}</p>
        </div>
        <div>
          <p className="text-sm text-neutral-textLight">Status:</p>
          <p className="font-medium">
            {requisition.status === "pending" ? "Sent for Approval" : 
             requisition.status === "rejected" ? "Rejected" : 
             requisition.status || "Draft"}
          </p>
        </div>
        <div>
          <p className="text-sm text-neutral-textLight">Required By:</p>
          <p className="font-medium">{formatDate(requisition.deliveryDate)}</p>
        </div>
      </div>
      
      {/* Supplier Info */}
      <div className="bg-neutral p-4 rounded-md mb-6">
        <h4 className="font-medium mb-2">Supplier Information</h4>
        {requisition.supplier ? (
          <>
            {/* Show depot information if available, otherwise show supplier information */}
            {requisition.depot ? (
              <>
                <p className="font-medium">{requisition.supplier.name} - {requisition.depot.name}</p>
                <p className="text-xs text-blue-600 mb-1">(Depot Location)</p>
                {requisition.depot.address && <p className="text-sm">{requisition.depot.address}</p>}
                {requisition.depot.email && <p className="text-sm text-primary">{requisition.depot.email}</p>}
                {requisition.depot.phone && <p className="text-sm">Phone: {requisition.depot.phone}</p>}
                {requisition.depot.contactPerson && <p className="text-sm">Contact: {requisition.depot.contactPerson}</p>}
              </>
            ) : (
              <>
                <p className="font-medium">{requisition.supplier.name}</p>
                {requisition.supplier.address && <p className="text-sm">{requisition.supplier.address}</p>}
                {requisition.supplier.email && <p className="text-sm text-primary">{requisition.supplier.email}</p>}
              </>
            )}
          </>
        ) : (
          <p className="text-sm text-neutral-textLight">No supplier selected</p>
        )}
      </div>
      
      {/* Items Summary */}
      <h4 className="font-medium mb-2">Items Summary</h4>
      <div className="overflow-x-auto mb-6">
        <table className="min-w-full divide-y divide-neutral-secondary border border-neutral-secondary rounded-md">
          <thead className="bg-neutral-secondary">
            <tr>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">#</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Description</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Quantity</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Unit</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Unit Price</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">VAT</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Total</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-neutral-secondary">
            {(requisition.items && requisition.items.length > 0) ? requisition.items.map((item, index) => {
              const quantity = Number(item.quantity) || 0;
              const unitPrice = parseFloat(item.unitPrice?.toString()) || 0;
              const totalPrice = quantity * unitPrice;
              
              return (
                <tr key={index}>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">{index + 1}</td>
                  <td className="px-4 py-2 text-sm text-neutral-text">{item.description}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">{quantity}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">{item.unit}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">
                    {formatCurrency(unitPrice)}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">
                    {item.vatType || "VAT 20%"}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-neutral-text">
                    {formatCurrency(totalPrice)}
                  </td>
                </tr>
              );
            }) : (
              <tr>
                <td colSpan={7} className="px-4 py-4 text-center text-sm text-neutral-textLight">
                  No items found in this requisition.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot className="bg-neutral-secondary">
            {/* Calculate subtotal and VAT amounts based on items */}
            {(() => {
              // Safely access items array
              const items = requisition.items || [];
              
              // Calculate totals
              const subtotal = items.reduce((sum, item) => {
                const quantity = Number(item.quantity) || 0;
                const unitPrice = parseFloat(item.unitPrice) || 0;
                return sum + (quantity * unitPrice);
              }, 0);
              
              // Calculate each VAT type amount
              let vat20Amount = 0;
              let vatCisAmount = 0;
              let vat0Items = false;
              
              items.forEach(item => {
                const quantity = Number(item.quantity) || 0;
                const unitPrice = parseFloat(item.unitPrice) || 0;
                const itemSubtotal = quantity * unitPrice;
                
                if (item.vatType === "VAT 20%") {
                  vat20Amount += itemSubtotal * 0.2;
                } else if (item.vatType === "20% RC CIS (0%)") {
                  vatCisAmount += itemSubtotal * 0.2;
                } else if (item.vatType === "VAT 0%") {
                  vat0Items = true;
                }
              });
              
              return (
                <>
                  <tr>
                    <td colSpan={6} className="px-4 py-2 text-sm font-medium text-right">Subtotal:</td>
                    <td className="px-4 py-2 text-sm font-medium">
                      {formatCurrency(subtotal)}
                    </td>
                  </tr>
                  {vat0Items && (
                    <tr>
                      <td colSpan={6} className="px-4 py-2 text-sm font-medium text-right">No VAT:</td>
                      <td className="px-4 py-2 text-sm font-medium">
                        {formatCurrency(0)}
                      </td>
                    </tr>
                  )}
                  {vat20Amount > 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-2 text-sm font-medium text-right">VAT 20%:</td>
                      <td className="px-4 py-2 text-sm font-medium">
                        {formatCurrency(vat20Amount)}
                      </td>
                    </tr>
                  )}
                  {vatCisAmount > 0 && (
                    <>
                      <tr>
                        <td colSpan={6} className="px-4 py-2 text-sm font-medium text-right">VAT 20%:</td>
                        <td className="px-4 py-2 text-sm font-medium">
                          {formatCurrency(vatCisAmount)}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={6} className="px-4 py-2 text-sm font-medium text-right">VAT -20%:</td>
                        <td className="px-4 py-2 text-sm font-medium">
                          {formatCurrency(-vatCisAmount)}
                        </td>
                      </tr>
                    </>
                  )}
                  <tr className="bg-neutral-secondary/40">
                    <td colSpan={6} className="px-4 py-2 text-sm font-medium text-right">Total Amount:</td>
                    <td className="px-4 py-2 text-sm font-bold">
                      {formatCurrency(subtotal + vat20Amount)}
                    </td>
                  </tr>
                </>
              );
            })()}
          </tfoot>
        </table>
      </div>
      
      {/* Delivery Info */}
      <div className="grid grid-cols-1 gap-4 mb-6">
        <div>
          <p className="text-sm text-neutral-textLight">Delivery Address:</p>
          <p className="font-medium">{requisition.deliveryAddress || "N/A"}</p>
        </div>
        <div>
          <p className="text-sm text-neutral-textLight">Delivery Date:</p>
          <p className="font-medium">{formatDate(requisition.deliveryDate)}</p>
        </div>
        {requisition.deliveryInstructions && (
          <div>
            <p className="text-sm text-neutral-textLight">Delivery Instructions:</p>
            <p className="font-medium">{requisition.deliveryInstructions}</p>
          </div>
        )}
      </div>
      
      {/* Rejection Reason (if rejected) */}
      {requisition.status === "rejected" && requisition.rejectionReason && (
        <div className="bg-red-50 p-4 rounded-md mb-6 border border-red-200">
          <h4 className="font-medium mb-2 text-red-800">Rejection Reason</h4>
          <p className="text-red-700">{requisition.rejectionReason}</p>
        </div>
      )}
      
      {/* Terms and Conditions */}
      {requisition.terms && (
        <div className="bg-neutral p-4 rounded-md mb-6">
          <h4 className="font-medium mb-2">Terms and Conditions</h4>
          <p className="text-sm">By submitting this requisition, I confirm that all information is accurate and approve the purchase of items listed above.</p>
        </div>
      )}
      
      {/* Signature Section */}
      <div className="border-t border-neutral-secondary pt-4 mb-6">
        <div>
          <p className="text-sm text-neutral-textLight">Requested By:</p>
          <p className="font-medium">
            {requisition.user 
              ? `${requisition.user.firstName || ''} ${requisition.user.lastName || ''}`.trim() || requisition.user.email
              : requisition.requestedByName 
                ? `${requisition.requestedByName} (removed)`
                : "Unknown User"}
          </p>
          <p className="text-xs text-neutral-textLight">
            {requisition.user?.role === 'finance' ? 'Finance Team' : 'Project Manager'}
          </p>
          <p className="text-xs text-neutral-textLight">{formatDate(requisition.requestDate)}</p>
        </div>
      </div>
      
      {/* Action Buttons (only visible in non-print mode) */}
      <div className="no-print flex justify-end space-x-3 mt-6">
        {onExportPdf && (
          <Button 
            onClick={onExportPdf} 
            variant="outline"
          >
            <FileDown className="mr-2 h-4 w-4" />
            Export PDF
          </Button>
        )}
        {onEmail && (
          <Button 
            onClick={onEmail}
            disabled={!onEmail}
          >
            <Mail className="mr-2 h-4 w-4" />
            Email
          </Button>
        )}
      </div>
    </div>
  );
}
