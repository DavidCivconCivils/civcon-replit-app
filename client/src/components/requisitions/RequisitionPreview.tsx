
import { formatCurrency, formatDate } from "@/lib/utils";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Printer, FileDown, Mail, Calendar, MapPin, Building2, User, Package, AlertCircle, CheckCircle2, Clock, XCircle } from "lucide-react";
import { User as UserType } from "@shared/schema";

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
    user?: UserType | null;
    requestedById?: string;
    terms?: boolean;
  };
  onExportPdf?: () => void;
  onPrint?: () => void;
  onEmail?: () => void;
}

const getStatusInfo = (status?: string) => {
  switch (status?.toLowerCase()) {
    case 'approved':
      return {
        icon: CheckCircle2,
        label: 'Approved',
        className: 'bg-green-50 text-green-700 border-green-200',
        iconClassName: 'text-green-600'
      };
    case 'pending':
      return {
        icon: Clock,
        label: 'Pending Approval',
        className: 'bg-yellow-50 text-yellow-700 border-yellow-200',
        iconClassName: 'text-yellow-600'
      };
    case 'rejected':
      return {
        icon: XCircle,
        label: 'Rejected',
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

export default function RequisitionPreview({ requisition, onExportPdf, onPrint, onEmail }: RequisitionPreviewProps) {
  console.log("RequisitionPreview data:", requisition);
  console.log("Items array:", requisition?.items);
  console.log("Items length:", requisition?.items?.length);
  
  // Return a loading state or null if requisition is undefined
  if (!requisition) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading requisition details...</p>
        </div>
      </div>
    );
  }

  const statusInfo = getStatusInfo(requisition.status);
  const StatusIcon = statusInfo.icon;
  
  return (
    <div className="print-container max-w-5xl mx-auto">
      {/* Header Section */}
      <Card className="mb-6 bg-gradient-to-r from-blue-50 to-indigo-50 border-0 shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Package className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-2xl font-bold text-gray-900">Purchase Requisition</CardTitle>
                  {requisition.requisitionNumber && (
                    <p className="text-sm font-mono text-muted-foreground bg-white px-2 py-1 rounded inline-block mt-1">
                      {requisition.requisitionNumber}
                    </p>
                  )}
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
        {/* Project Information */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              Project Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">Project Name</p>
              <p className="font-medium">
                {requisition.project 
                  ? requisition.project.name
                  : "No project specified"}
              </p>
              {requisition.project?.contractNumber && (
                <p className="text-sm text-muted-foreground font-mono">
                  Contract: {requisition.project.contractNumber}
                </p>
              )}
            </div>
            
            <Separator />
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <p className="text-sm font-medium text-muted-foreground">Request Date</p>
                </div>
                <p className="font-medium">{formatDate(requisition.requestDate)}</p>
              </div>
              
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <p className="text-sm font-medium text-muted-foreground">Required By</p>
                </div>
                <p className="font-medium">{formatDate(requisition.deliveryDate)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Supplier Information */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Supplier Information
            </CardTitle>
          </CardHeader>
          <CardContent>
            {requisition.supplier ? (
              <div className="space-y-3">
                {requisition.depot ? (
                  <>
                    <div>
                      <p className="font-semibold text-lg">{requisition.supplier.name}</p>
                      <Badge variant="secondary" className="mt-1">
                        {requisition.depot.name}
                      </Badge>
                    </div>
                    
                    <Separator />
                    
                    <div className="space-y-2">
                      {requisition.depot.address && (
                        <div className="flex items-start gap-2">
                          <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                          <p className="text-sm">{requisition.depot.address}</p>
                        </div>
                      )}
                      
                      {requisition.depot.email && (
                        <p className="text-sm text-primary font-medium">{requisition.depot.email}</p>
                      )}
                      
                      {requisition.depot.phone && (
                        <p className="text-sm">📞 {requisition.depot.phone}</p>
                      )}
                      
                      {requisition.depot.contactPerson && (
                        <p className="text-sm">👤 {requisition.depot.contactPerson}</p>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-lg">{requisition.supplier.name}</p>
                    <Separator />
                    <div className="space-y-2">
                      {requisition.supplier.address && (
                        <div className="flex items-start gap-2">
                          <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                          <p className="text-sm">{requisition.supplier.address}</p>
                        </div>
                      )}
                      {requisition.supplier.email && (
                        <p className="text-sm text-primary font-medium">{requisition.supplier.email}</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="text-center py-4">
                <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No supplier selected</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Items Section */}
      <Card className="mb-6 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            Items Summary
            <Badge variant="outline" className="ml-2">
              {requisition.items?.length || 0} item{(requisition.items?.length || 0) !== 1 ? 's' : ''}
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
                {(requisition.items && requisition.items.length > 0) ? requisition.items.map((item, index) => {
                  const quantity = Number(item.quantity) || 0;
                  const unitPrice = parseFloat(item.unitPrice?.toString()) || 0;
                  const totalPrice = quantity * unitPrice;
                  
                  return (
                    <tr key={index} className="border-b border-gray-100 hover:bg-gray-50/50">
                      <td className="py-3 px-4 text-sm font-medium text-gray-600">{index + 1}</td>
                      <td className="py-3 px-4 text-sm font-medium">{item.description}</td>
                      <td className="py-3 px-4 text-sm">{quantity}</td>
                      <td className="py-3 px-4 text-sm">{item.unit}</td>
                      <td className="py-3 px-4 text-sm font-mono">{formatCurrency(unitPrice)}</td>
                      <td className="py-3 px-4 text-sm">
                        <Badge variant={item.vatType === "VAT 0%" ? "secondary" : "default"} className="text-xs">
                          {item.vatType || "VAT 20%"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-sm font-mono font-semibold">{formatCurrency(totalPrice)}</td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan={7} className="py-8 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <Package className="h-8 w-8 text-muted-foreground" />
                        <p className="text-sm text-muted-foreground">No items found in this requisition.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
              
              {/* Totals Footer */}
              {requisition.items && requisition.items.length > 0 && (
                <tfoot className="bg-gray-50">
                  {(() => {
                    const items = requisition.items || [];
                    const subtotal = items.reduce((sum, item) => {
                      const quantity = Number(item.quantity) || 0;
                      const unitPrice = parseFloat(item.unitPrice) || 0;
                      return sum + (quantity * unitPrice);
                    }, 0);
                    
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
                        <tr className="bg-primary/10">
                          <td colSpan={6} className="py-3 px-4 text-base font-bold text-right">Total Amount:</td>
                          <td className="py-3 px-4 text-base font-mono font-bold text-primary">{formatCurrency(subtotal + vat20Amount)}</td>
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
            <MapPin className="h-5 w-5 text-primary" />
            Delivery Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-2">Delivery Address</p>
              <p className="font-medium">{requisition.deliveryAddress || "N/A"}</p>
            </div>
            
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm font-medium text-muted-foreground">Delivery Date</p>
              </div>
              <p className="font-medium">{formatDate(requisition.deliveryDate)}</p>
            </div>
            
            {requisition.deliveryInstructions && (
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

      {/* Rejection Reason (if rejected) */}
      {requisition.status === "rejected" && requisition.rejectionReason && (
        <Card className="mb-6 border-red-200 bg-red-50 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2 text-red-800">
              <XCircle className="h-5 w-5" />
              Rejection Reason
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="bg-white p-4 rounded-lg border border-red-200">
              <p className="text-red-700">{requisition.rejectionReason}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Terms and Signature Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {requisition.terms && (
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                Terms and Conditions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                By submitting this requisition, I confirm that all information is accurate and approve the purchase of items listed above.
              </p>
            </CardContent>
          </Card>
        )}

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Requested By
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <p className="font-semibold">
                {requisition.user ? `${requisition.user.firstName || ''} ${requisition.user.lastName || ''}`.trim() || requisition.user.email : "Unknown User"}
              </p>
              <Badge variant="outline">
                {requisition.user?.role === 'finance' ? 'Finance Team' : 'Project Manager'}
              </Badge>
              <p className="text-xs text-muted-foreground">{formatDate(requisition.requestDate)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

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
            {onEmail && (
              <Button onClick={onEmail} disabled={!onEmail} className="flex items-center gap-2">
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
