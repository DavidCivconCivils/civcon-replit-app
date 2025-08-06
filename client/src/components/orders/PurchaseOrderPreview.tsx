
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/ui/status-badge";
import { Printer, FileDown, Mail, Calendar, MapPin, Building2, User, Package, AlertCircle, CheckCircle2, Clock, XCircle, FileText } from "lucide-react";
import { User as UserType, PurchaseOrder, Requisition, Project, Supplier, RequisitionItem } from "@shared/schema";

interface PurchaseOrderPreviewProps {
  data: PurchaseOrder & {
    requisition?: Requisition;
    items?: RequisitionItem[];
    project?: Project;
    supplier?: Supplier;
    user?: UserType;
  };
  onExportPdf?: () => void;
  onEmail?: () => void;
  onExportWCS?: () => void;
}

const getStatusInfo = (status?: string) => {
  switch (status?.toLowerCase()) {
    case 'issued':
      return {
        icon: CheckCircle2,
        label: 'Issued',
        className: 'bg-green-50 text-green-700 border-green-200',
        iconClassName: 'text-green-600'
      };
    case 'pending':
      return {
        icon: Clock,
        label: 'Pending',
        className: 'bg-yellow-50 text-yellow-700 border-yellow-200',
        iconClassName: 'text-yellow-600'
      };
    case 'cancelled':
      return {
        icon: XCircle,
        label: 'Cancelled',
        className: 'bg-red-50 text-red-700 border-red-200',
        iconClassName: 'text-red-600'
      };
    default:
      return {
        icon: AlertCircle,
        label: 'Draft',
        className: 'bg-gray-50 text-gray-700 border-gray-200',
        iconClassName: 'text-gray-600'
      };
  }
};

export default function PurchaseOrderPreview({ data, onExportPdf, onEmail, onExportWCS }: PurchaseOrderPreviewProps) {
  console.log("PurchaseOrderPreview data:", data);
  
  // Add null checks/defaults to prevent errors and type safety
  const items = data.items || [];
  const requisition = data.requisition || {} as Requisition;
  const project = data.project || {} as Project;
  const supplier = data.supplier || {} as Supplier;
  const user = data.user || {} as UserType;
  const totalAmount = data.totalAmount?.toString() || "0";
  
  console.log("Detailed purchase order data:", { 
    project, 
    supplier, 
    requisition, 
    items, 
    approver: user 
  });

  const statusInfo = getStatusInfo(data.status);
  const StatusIcon = statusInfo.icon;
  
  return (
    <div className="print-container max-w-5xl mx-auto">
      {/* Header Section */}
      <Card className="mb-6 bg-gradient-to-r from-emerald-50 to-teal-50 border-0 shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-600/10 rounded-lg">
                  <FileText className="h-6 w-6 text-emerald-600" />
                </div>
                <div>
                  <CardTitle className="text-2xl font-bold text-gray-900">Purchase Order</CardTitle>
                  <p className="text-sm font-mono text-muted-foreground bg-white px-2 py-1 rounded inline-block mt-1">
                    {data.poNumber}
                  </p>
                </div>
              </div>
              
              <div className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border ${statusInfo.className}`}>
                <StatusIcon className={`h-4 w-4 ${statusInfo.iconClassName}`} />
                <span className="font-medium text-sm">{statusInfo.label}</span>
              </div>
            </div>
            
            <div className="h-16 w-48 flex items-center justify-center">
              <img src="/Civcon Civils Logo.png" alt="Civcon Logo" className="h-full object-contain" />
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Key Information Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Purchase Order Details */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <FileText className="h-5 w-5 text-emerald-600" />
              Purchase Order Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">PO Number</p>
                <p className="font-mono font-medium">{data.poNumber || "Not specified"}</p>
              </div>
              
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <p className="text-sm font-medium text-muted-foreground">Issue Date</p>
                </div>
                <p className="font-medium">{data.issueDate ? formatDate(data.issueDate) : "Not specified"}</p>
              </div>
            </div>
            
            <Separator />
            
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">Project</p>
              <p className="font-medium">
                {project && project.name 
                  ? `${project.name} (${project.contractNumber || 'No contract'})` 
                  : "Not specified"}
              </p>
            </div>
            
            {requisition && requisition.requisitionNumber && (
              <>
                <Separator />
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">Original Requisition</p>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono">
                      {requisition.requisitionNumber}
                    </Badge>
                    {requisition.requestDate && (
                      <span className="text-xs text-muted-foreground">
                        {formatDate(requisition.requestDate)}
                      </span>
                    )}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Supplier Information */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="h-5 w-5 text-emerald-600" />
              Supplier Information
            </CardTitle>
          </CardHeader>
          <CardContent>
            {supplier && supplier.name ? (
              <div className="space-y-3">
                <div>
                  <p className="font-semibold text-lg">{supplier.name}</p>
                </div>
                
                <Separator />
                
                <div className="space-y-2">
                  {supplier.address && (
                    <div className="flex items-start gap-2">
                      <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                      <p className="text-sm">{supplier.address}</p>
                    </div>
                  )}
                  
                  {supplier.email && (
                    <p className="text-sm text-primary font-medium">{supplier.email}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-4">
                <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No supplier information</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Items Section */}
      <Card className="mb-6 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Package className="h-5 w-5 text-emerald-600" />
            Purchase Order Items
            <Badge variant="outline" className="ml-2">
              {items.length} item{items.length !== 1 ? 's' : ''}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 font-semibold text-sm text-gray-700 bg-gray-50">#</th>
                  <th className="text-left py-3 px-4 font-semibold text-sm text-gray-700 bg-gray-50">Description</th>
                  <th className="text-left py-3 px-4 font-semibold text-sm text-gray-700 bg-gray-50">Qty</th>
                  <th className="text-left py-3 px-4 font-semibold text-sm text-gray-700 bg-gray-50">Unit</th>
                  <th className="text-left py-3 px-4 font-semibold text-sm text-gray-700 bg-gray-50">Unit Price</th>
                  <th className="text-left py-3 px-4 font-semibold text-sm text-gray-700 bg-gray-50">VAT</th>
                  <th className="text-left py-3 px-4 font-semibold text-sm text-gray-700 bg-gray-50">Total</th>
                </tr>
              </thead>
              <tbody>
                {items && items.length > 0 ? (
                  items.map((item, index) => (
                    <tr key={index} className="border-b border-gray-100 hover:bg-gray-50/50">
                      <td className="py-3 px-4 text-sm font-medium text-gray-600">{index + 1}</td>
                      <td className="py-3 px-4 text-sm font-medium">{item.description}</td>
                      <td className="py-3 px-4 text-sm">{item.quantity}</td>
                      <td className="py-3 px-4 text-sm">{item.unit}</td>
                      <td className="py-3 px-4 text-sm font-mono">{formatCurrency(parseFloat(item.unitPrice || "0"))}</td>
                      <td className="py-3 px-4 text-sm">
                        <Badge variant={item.vatType === "VAT 0%" ? "secondary" : "default"} className="text-xs">
                          {item.vatType || "VAT 20%"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-sm font-mono font-semibold">{formatCurrency(parseFloat(item.totalPrice || "0"))}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-8 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <Package className="h-8 w-8 text-muted-foreground" />
                        <p className="text-sm text-muted-foreground">No items found in this purchase order.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
              
              {/* Totals Footer */}
              {items && items.length > 0 && (
                <tfoot className="bg-gray-50">
                  {(() => {
                    const subtotal = items.reduce((sum, item) => {
                      const quantity = Number(item.quantity) || 0;
                      const unitPrice = parseFloat(item.unitPrice || "0") || 0;
                      return sum + (quantity * unitPrice);
                    }, 0);
                    
                    let vat20Amount = 0;
                    let vatCisAmount = 0;
                    let vat0Items = false;
                    
                    items.forEach(item => {
                      const quantity = Number(item.quantity) || 0;
                      const unitPrice = parseFloat(item.unitPrice || "0") || 0;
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
                          <td colSpan={6} className="py-2 px-4 text-sm font-semibold text-right">Subtotal:</td>
                          <td className="py-2 px-4 text-sm font-mono font-semibold">{formatCurrency(subtotal)}</td>
                        </tr>
                        {vat0Items && (
                          <tr>
                            <td colSpan={6} className="py-2 px-4 text-sm font-semibold text-right">No VAT:</td>
                            <td className="py-2 px-4 text-sm font-mono font-semibold">{formatCurrency(0)}</td>
                          </tr>
                        )}
                        {vat20Amount > 0 && (
                          <tr>
                            <td colSpan={6} className="py-2 px-4 text-sm font-semibold text-right">VAT 20%:</td>
                            <td className="py-2 px-4 text-sm font-mono font-semibold">{formatCurrency(vat20Amount)}</td>
                          </tr>
                        )}
                        {vatCisAmount > 0 && (
                          <>
                            <tr>
                              <td colSpan={6} className="py-2 px-4 text-sm font-semibold text-right">VAT 20%:</td>
                              <td className="py-2 px-4 text-sm font-mono font-semibold">{formatCurrency(vatCisAmount)}</td>
                            </tr>
                            <tr>
                              <td colSpan={6} className="py-2 px-4 text-sm font-semibold text-right">VAT -20%:</td>
                              <td className="py-2 px-4 text-sm font-mono font-semibold">{formatCurrency(-vatCisAmount)}</td>
                            </tr>
                          </>
                        )}
                        <tr className="bg-emerald-50/50">
                          <td colSpan={6} className="py-3 px-4 text-base font-bold text-right">Total Amount:</td>
                          <td className="py-3 px-4 text-base font-mono font-bold text-emerald-700">{formatCurrency(subtotal + vat20Amount)}</td>
                        </tr>
                      </>
                    );
                  })()}
                </tfoot>
              )}
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Delivery Information */}
      <Card className="mb-6 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <MapPin className="h-5 w-5 text-emerald-600" />
            Delivery Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-2">Delivery Address</p>
              <p className="font-medium">{requisition && requisition.deliveryAddress ? requisition.deliveryAddress : "N/A"}</p>
            </div>
            
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm font-medium text-muted-foreground">Required By</p>
              </div>
              <p className="font-medium">
                {requisition && requisition.deliveryDate ? formatDate(requisition.deliveryDate) : "N/A"}
              </p>
            </div>
            
            {requisition && requisition.deliveryInstructions && (
              <div className="md:col-span-2">
                <p className="text-sm font-medium text-muted-foreground mb-2">Delivery Instructions</p>
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                  <p className="text-sm text-blue-800">{requisition.deliveryInstructions}</p>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Approval Information */}
      <Card className="mb-6 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            Approval Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-2">Approved By</p>
              <div className="space-y-1">
                <p className="font-semibold">
                  {data.user 
                    ? `${data.user.firstName || ''} ${data.user.lastName || ''}`.trim() || data.user.email
                    : "Finance Team"}
                </p>
                <Badge variant="outline">Finance Team</Badge>
                <p className="text-xs text-muted-foreground">{data.issueDate ? formatDate(data.issueDate) : "N/A"}</p>
              </div>
            </div>
            
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-2">Original Requisition</p>
              <div className="space-y-1">
                <p className="font-mono font-medium">
                  {requisition && requisition.requisitionNumber ? requisition.requisitionNumber : "N/A"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Date: {requisition && requisition.requestDate ? formatDate(requisition.requestDate) : "N/A"}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Action Buttons (only visible in non-print mode) */}
      <Card className="no-print shadow-sm">
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row justify-end gap-3">
            {onExportPdf && (
              <Button onClick={onExportPdf} variant="outline" className="flex items-center gap-2">
                <FileDown className="h-4 w-4" />
                Export PDF
              </Button>
            )}
            {onExportWCS && (
              <Button onClick={onExportWCS} variant="outline" className="flex items-center gap-2">
                <FileDown className="h-4 w-4" />
                Export to WCS
              </Button>
            )}
            {onEmail && (
              <Button onClick={onEmail} className="flex items-center gap-2">
                <Mail className="h-4 w-4" />
                Email
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
