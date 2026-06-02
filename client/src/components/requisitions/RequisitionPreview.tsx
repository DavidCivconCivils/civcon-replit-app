import { formatCurrency, formatDate } from "@/lib/utils";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Printer, FileDown, Mail } from "lucide-react";
import { User } from "@shared/schema";
import { WorksTypeBadge } from "@/components/ui/works-type-badge";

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
    financialControllerNote?: string | null;
    financialControllerApprovedByName?: string | null;
    financialControllerApprovedAt?: string | Date | null;
    items: {
      description: string;
      quantity: number;
      unit: string;
      unitPrice: string;
      totalPrice: string;
    }[];
    totalAmount: string;
    user?: User | null;
    requestedById?: string;
    requestedByName?: string;
    terms?: boolean;
    worksType?: string | null;
  };
  onExportPdf?: () => void;
  onPrint?: () => void;
  onEmail?: () => void;
}

export default function RequisitionPreview({ requisition, onExportPdf, onPrint, onEmail }: RequisitionPreviewProps) {
  console.log("RequisitionPreview data:", requisition);
  console.log("Items array:", requisition?.items);
  console.log("Items length:", requisition?.items?.length);
  
  if (!requisition) {
    return <div className="p-4">Loading requisition details...</div>;
  }

  const items = requisition.items || [];
  const total = items.reduce((sum, item) => {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = parseFloat(item.unitPrice) || 0;
    return sum + (quantity * unitPrice);
  }, 0);
  
  return (
    <div className="print-container">
      {/* Requisition Header - Stacks on mobile */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-6">
        <div className="order-2 sm:order-1">
          <h2 className="text-lg sm:text-xl font-bold text-neutral-text">Purchase Requisition</h2>
          {requisition.requisitionNumber && (
            <p className="text-sm text-neutral-textLight font-mono">{requisition.requisitionNumber}</p>
          )}
        </div>
        <div className="order-1 sm:order-2 h-12 sm:h-16 w-32 sm:w-48 flex items-center justify-start sm:justify-center">
          <img src="/Civcon Civils Logo.png" alt="Civcon Logo" className="h-full object-contain" />
        </div>
      </div>
      
      {/* Project & Date Info - Single column on mobile, 2 columns on desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-6">
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Project:</p>
          <p className="text-sm sm:text-base font-medium">
            {requisition.project 
              ? `${requisition.project.name} (${requisition.project.contractNumber})` 
              : "No project specified"}
          </p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Date:</p>
          <p className="text-sm sm:text-base font-medium">{formatDate(requisition.requestDate)}</p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Status:</p>
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm sm:text-base font-medium">
              {requisition.status === "pending" ? "Sent for Approval" :
               requisition.status === "rejected" ? "Rejected" :
               requisition.status || "Draft"}
            </p>
            <WorksTypeBadge worksType={requisition.worksType} />
          </div>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Required By:</p>
          <p className="text-sm sm:text-base font-medium">{formatDate(requisition.deliveryDate)}</p>
        </div>
      </div>
      
      {/* Supplier Info */}
      <div className="bg-neutral p-3 sm:p-4 rounded-md mb-6">
        <h4 className="text-sm sm:text-base font-medium mb-2">Supplier Information</h4>
        {requisition.supplier ? (
          <>
            {requisition.depot ? (
              <>
                <p className="text-sm sm:text-base font-medium">{requisition.supplier.name} - {requisition.depot.name}</p>
                <p className="text-xs text-blue-600 mb-1">(Depot Location)</p>
                {requisition.depot.address && <p className="text-xs sm:text-sm">{requisition.depot.address}</p>}
                {requisition.depot.email && <p className="text-xs sm:text-sm text-primary break-all">{requisition.depot.email}</p>}
                {requisition.depot.phone && <p className="text-xs sm:text-sm">Phone: {requisition.depot.phone}</p>}
                {requisition.depot.contactPerson && <p className="text-xs sm:text-sm">Contact: {requisition.depot.contactPerson}</p>}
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
      <h4 className="text-sm sm:text-base font-medium mb-2">Items Summary</h4>
      
      {/* Mobile Card Layout - visible on small screens */}
      <div className="block sm:hidden space-y-3 mb-6">
        {items.length > 0 ? items.map((item, index) => {
          const quantity = Number(item.quantity) || 0;
          const unitPrice = parseFloat(item.unitPrice?.toString()) || 0;
          const totalPrice = quantity * unitPrice;
          
          return (
            <div key={index} className="bg-white border border-neutral-secondary rounded-lg p-3">
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs text-neutral-textLight">#{index + 1}</span>
                <span className="text-sm font-semibold text-primary">{formatCurrency(totalPrice)}</span>
              </div>
              <p className="text-sm font-medium text-neutral-text mb-2 line-clamp-2">{item.description}</p>
              <div className="flex justify-between text-xs text-neutral-textLight">
                <span>{quantity} {item.unit}</span>
                <span>@ {formatCurrency(unitPrice)} each</span>
              </div>
            </div>
          );
        }) : (
          <div className="text-center py-4 text-sm text-neutral-textLight">
            No items found in this requisition.
          </div>
        )}
        
        {/* Mobile Total */}
        <div className="bg-neutral-secondary/40 rounded-lg p-3 flex justify-between items-center">
          <span className="text-sm font-medium">Total Amount:</span>
          <span className="text-base font-bold">{formatCurrency(total)}</span>
        </div>
      </div>
      
      {/* Desktop Table Layout - hidden on small screens */}
      <div className="hidden sm:block overflow-x-auto mb-6">
        <table className="min-w-full divide-y divide-neutral-secondary border border-neutral-secondary rounded-md">
          <thead className="bg-neutral-secondary">
            <tr>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">#</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Description</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Quantity</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Unit</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Unit Price</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-neutral-textLight tracking-wider">Total</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-neutral-secondary">
            {items.length > 0 ? items.map((item, index) => {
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
                    {formatCurrency(totalPrice)}
                  </td>
                </tr>
              );
            }) : (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-sm text-neutral-textLight">
                  No items found in this requisition.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot className="bg-neutral-secondary">
            <tr className="bg-neutral-secondary/40">
              <td colSpan={5} className="px-4 py-2 text-sm font-medium text-right">Total Amount:</td>
              <td className="px-4 py-2 text-sm font-bold">
                {formatCurrency(total)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      
      {/* Delivery Info */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 mb-6">
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Delivery Address:</p>
          <p className="text-sm sm:text-base font-medium">{requisition.deliveryAddress || "N/A"}</p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Delivery Date:</p>
          <p className="text-sm sm:text-base font-medium">{formatDate(requisition.deliveryDate)}</p>
        </div>
        {requisition.deliveryInstructions && (
          <div>
            <p className="text-xs sm:text-sm text-neutral-textLight">Delivery Instructions:</p>
            <p className="text-sm sm:text-base font-medium">{requisition.deliveryInstructions}</p>
          </div>
        )}
      </div>
      
      {/* Rejection Reason (if rejected) */}
      {requisition.status === "rejected" && requisition.rejectionReason && (
        <div className="bg-red-50 p-3 sm:p-4 rounded-md mb-6 border border-red-200">
          <h4 className="text-sm sm:text-base font-medium mb-2 text-red-800">Rejection Reason</h4>
          <p className="text-sm text-red-700">{requisition.rejectionReason}</p>
        </div>
      )}

      {/* Financial Controller allocation note (for the finance team) */}
      {requisition.financialControllerNote && (
        <div className="bg-indigo-50 p-3 sm:p-4 rounded-md mb-6 border border-indigo-200 no-print">
          <h4 className="text-sm sm:text-base font-medium mb-1 text-indigo-900">
            Financial Controller Note for Finance Team
          </h4>
          {requisition.financialControllerApprovedByName && (
            <p className="text-xs text-indigo-700 mb-2">
              Added by {requisition.financialControllerApprovedByName}
              {requisition.financialControllerApprovedAt ? ` on ${formatDate(requisition.financialControllerApprovedAt as any)}` : ''}
            </p>
          )}
          <p className="text-sm text-indigo-800 whitespace-pre-wrap">{requisition.financialControllerNote}</p>
        </div>
      )}
      
      {/* Terms and Conditions */}
      {requisition.terms && (
        <div className="bg-neutral p-3 sm:p-4 rounded-md mb-6">
          <h4 className="text-sm sm:text-base font-medium mb-2">Terms and Conditions</h4>
          <p className="text-xs sm:text-sm">By submitting this requisition, I confirm that all information is accurate and approve the purchase of items listed above.</p>
        </div>
      )}
      
      {/* Signature Section */}
      <div className="border-t border-neutral-secondary pt-4 mb-6">
        <div>
          <p className="text-xs sm:text-sm text-neutral-textLight">Requested By:</p>
          <p className="text-sm sm:text-base font-medium">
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
      
      {/* Action Buttons - Full width stacked on mobile, inline on desktop */}
      <div className="no-print flex flex-col sm:flex-row sm:justify-end gap-2 sm:gap-3 mt-6">
        {onExportPdf && (
          <Button 
            onClick={onExportPdf} 
            variant="outline"
            className="w-full sm:w-auto h-11 sm:h-10"
            data-testid="button-export-pdf"
          >
            <FileDown className="mr-2 h-4 w-4" />
            Export PDF
          </Button>
        )}
        {onEmail && (
          <Button 
            onClick={onEmail}
            disabled={!onEmail}
            className="w-full sm:w-auto h-11 sm:h-10"
            data-testid="button-email"
          >
            <Mail className="mr-2 h-4 w-4" />
            Email
          </Button>
        )}
      </div>
    </div>
  );
}
