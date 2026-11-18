import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { WorksTypeBadge } from "@/components/ui/works-type-badge";
import { FileDown, Mail } from "lucide-react";
import { User, PurchaseOrder, Requisition, Project, Supplier, RequisitionItem } from "@shared/schema";
import { CompanyLogo } from "@/components/layout/CompanyLogo";
import { QuickBooksSyncBadge } from "./QuickBooksSyncBadge";

interface PurchaseOrderPreviewProps {
  data: PurchaseOrder & {
    requisition?: Requisition;
    items?: RequisitionItem[];
    project?: Project;
    supplier?: Supplier;
    user?: User;
  };
  onExportPdf?: () => void;
  onEmail?: () => void;
  onExportWCS?: () => void;
  isEmailing?: boolean;
}

export default function PurchaseOrderPreview({ data, onExportPdf, onEmail, onExportWCS, isEmailing = false }: PurchaseOrderPreviewProps) {
  const items = data.items || [];
  const requisition = data.requisition || {} as Requisition;
  const project = data.project || {} as Project;
  const supplier = data.supplier || {} as Supplier;
  const totalAmount = data.totalAmount?.toString() || "0";

  const netTotal = items.reduce((sum, item) => {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = parseFloat(item.unitPrice || "0") || 0;
    return sum + (quantity * unitPrice);
  }, 0);
  
  return (
    <div className="print-container">
      {/* Purchase Order Header - Stacks on mobile */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-6">
        <div className="order-2 sm:order-1">
          <h2 className="text-lg sm:text-xl font-bold text-foreground">Purchase Order</h2>
          <p className="text-sm text-muted-foreground font-mono">{data.poNumber}</p>
        </div>
        <div className="order-1 sm:order-2 h-12 sm:h-16 w-32 sm:w-48 flex items-center justify-start sm:justify-center">
          <CompanyLogo className="h-full object-contain" />
        </div>
      </div>
      
      <div className="no-print mb-4">
        <QuickBooksSyncBadge order={{ ...data, supplierId: data.supplier?.id ?? data.requisition?.supplierId }} detailed />
      </div>

      {/* Financial Controller allocation note — shown prominently so Finance keys it into
          QuickBooks against the correct code before issuing. */}
      {(data.financialControllerNote || requisition?.financialControllerNote) && (
        <div className="no-print rounded-md border-l-4 border-primary bg-primary/5 p-3 sm:p-4 mb-6" data-testid="po-fc-note">
          <p className="text-xs sm:text-sm font-semibold text-primary mb-1">Financial Controller note for Finance</p>
          <p className="text-sm sm:text-base whitespace-pre-wrap">{data.financialControllerNote || requisition?.financialControllerNote}</p>
        </div>
      )}

      {/* Project & Date Info - Single column on mobile, 2 columns on desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-6">
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Project:</p>
          <p className="text-sm sm:text-base font-medium">
            {project && project.name 
              ? `${project.name} (${project.contractNumber || 'No contract'})` 
              : "Not specified"}
          </p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Date Issued:</p>
          <p className="text-sm sm:text-base font-medium">{data.issueDate ? formatDate(data.issueDate) : "Not issued"}</p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Purchase Order Number:</p>
          <p className="text-sm sm:text-base font-medium">{data.poNumber || "Not specified"}</p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Status:</p>
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge
              status={data.status || "draft"}
              type="purchase_order"
              variant="default"
            />
            <WorksTypeBadge worksType={(requisition as any)?.worksType} />
          </div>
        </div>
      </div>
      
      {/* Supplier Info */}
      <div className="bg-background p-3 sm:p-4 rounded-md mb-6">
        <h4 className="text-sm sm:text-base font-medium mb-2">Supplier Information</h4>
        {supplier && supplier.name ? (
          <>
            <p className="text-sm sm:text-base font-medium">{supplier.name}</p>
            {supplier.address && <p className="text-xs sm:text-sm">{supplier.address}</p>}
            {supplier.email && <p className="text-xs sm:text-sm text-primary break-all">{supplier.email}</p>}
          </>
        ) : (
          <p className="text-xs sm:text-sm text-muted-foreground">No supplier information</p>
        )}
      </div>
      
      {/* Items Table */}
      <h4 className="text-sm sm:text-base font-medium mb-2">Purchase Order Items</h4>
      
      {/* Mobile Card Layout - visible on small screens */}
      <div className="block sm:hidden space-y-3 mb-6">
        {items.length > 0 ? items.map((item, index) => {
          const quantity = Number(item.quantity) || 0;
          const unitPrice = parseFloat(item.unitPrice || "0") || 0;
          const totalPrice = parseFloat(item.totalPrice || "0") || (quantity * unitPrice);
          
          return (
            <div key={item.id ?? index} className="bg-card border border-border rounded-lg p-3">
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs text-muted-foreground">#{index + 1}</span>
                <span className="text-sm font-semibold text-primary">{formatCurrency(totalPrice)}</span>
              </div>
              <p className="text-sm font-medium text-foreground mb-2 line-clamp-2">{item.description}</p>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{quantity} {item.unit}</span>
                <span>@ {formatCurrency(unitPrice)} each</span>
              </div>
            </div>
          );
        }) : (
          <div className="text-center py-4 text-sm text-muted-foreground">
            No items found in this purchase order.
          </div>
        )}
        
        {/* Mobile Total */}
        <div className="bg-muted/40 rounded-lg p-3 flex justify-between items-center">
          <span className="text-sm font-medium">Net Total:</span>
          <span className="text-base font-bold">{formatCurrency(netTotal)}</span>
        </div>
      </div>
      
      {/* Desktop Table Layout - hidden on small screens */}
      <div className="hidden sm:block overflow-x-auto mb-6">
        <table className="min-w-full divide-y divide-border border border-border rounded-md">
          <thead className="bg-muted">
            <tr>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">#</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Description</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Quantity</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Unit</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Unit Price</th>
              <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-muted-foreground tracking-wider">Total</th>
            </tr>
          </thead>
          <tbody className="bg-card divide-y divide-border">
            {items.length > 0 ? (
              items.map((item, index) => (
                <tr key={item.id ?? index}>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">{index + 1}</td>
                  <td className="px-4 py-2 text-sm text-foreground">{item.description}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">{item.quantity}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">{item.unit}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">
                    {formatCurrency(parseFloat(item.unitPrice || "0"))}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground">
                    {formatCurrency(parseFloat(item.totalPrice || "0"))}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-sm text-muted-foreground">
                  No items found in this purchase order.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot className="bg-muted">
            <tr className="bg-muted/40">
              <td colSpan={5} className="px-4 py-2 text-sm font-medium text-right">Net Total:</td>
              <td className="px-4 py-2 text-sm font-bold">
                {formatCurrency(netTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      
      {/* Delivery Info - Single column on mobile, 2 columns on desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-6">
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Delivery Address:</p>
          <p className="text-sm sm:text-base font-medium">{requisition && requisition.deliveryAddress ? requisition.deliveryAddress : "N/A"}</p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Required By:</p>
          <p className="text-sm sm:text-base font-medium">
            {requisition && requisition.deliveryDate ? formatDate(requisition.deliveryDate) : "N/A"}
          </p>
        </div>
        {requisition && requisition.deliveryInstructions && (
          <div className="sm:col-span-2">
            <p className="text-xs sm:text-sm text-muted-foreground">Delivery Instructions:</p>
            <p className="text-sm sm:text-base font-medium">{requisition.deliveryInstructions}</p>
          </div>
        )}
      </div>
      
      {/* Original Requisition Info */}
      <div className="border-t border-border pt-4 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <div>
            <p className="text-xs sm:text-sm text-muted-foreground">Approved By:</p>
            <p className="text-sm sm:text-base font-medium">
              {data.user 
                ? `${data.user.firstName || ''} ${data.user.lastName || ''}`.trim() || data.user.email
                : data.approvedByName
                  ? `${data.approvedByName} (removed)`
                  : "Finance Team"}
            </p>
            <p className="text-xs text-muted-foreground">Finance Team</p>
            <p className="text-xs text-muted-foreground">{data.issueDate ? formatDate(data.issueDate) : "Not issued"}</p>
          </div>
          <div>
            <p className="text-xs sm:text-sm text-muted-foreground">Original Requisition:</p>
            <p className="text-sm sm:text-base font-medium">
              {requisition && requisition.requisitionNumber ? requisition.requisitionNumber : "N/A"}
            </p>
            <p className="text-xs text-muted-foreground">
              Date: {requisition && requisition.requestDate ? formatDate(requisition.requestDate) : "N/A"}
            </p>
          </div>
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
        {onExportWCS && (
          <Button 
            onClick={onExportWCS} 
            variant="outline"
            className="w-full sm:w-auto h-11 sm:h-10"
            data-testid="button-export-wcs"
          >
            <FileDown className="mr-2 h-4 w-4" />
            Export to WCS
          </Button>
        )}
        {onEmail && (
          <Button 
            onClick={onEmail}
            disabled={isEmailing}
            className="w-full sm:w-auto h-11 sm:h-10"
            data-testid="button-email"
          >
            <Mail className="mr-2 h-4 w-4" />
            {isEmailing ? "Sending..." : "Email"}
          </Button>
        )}
      </div>
    </div>
  );
}
