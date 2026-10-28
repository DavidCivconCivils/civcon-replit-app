import React, { useState } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Calendar, DollarSign, FileText, Package, Truck, User, AlertTriangle } from 'lucide-react';
import type { PurchaseOrder } from '@shared/schema';
import { format } from 'date-fns';
import { parseDateOnly } from '@/components/requisitions/requisitionHelpers';

interface PurchaseOrderDeleteConfirmationProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  purchaseOrder: PurchaseOrder & {
    project?: { name: string; contractNumber: string } | null;
    supplier?: { name: string } | null;
    requisition?: { requisitionNumber: string } | null;
    depot?: { name: string; address: string } | null;
  };
  isDeleting: boolean;
}

export default function PurchaseOrderDeleteConfirmation({
  isOpen,
  onClose,
  onConfirm,
  purchaseOrder,
  isDeleting
}: PurchaseOrderDeleteConfirmationProps) {
  const [deletionReason, setDeletionReason] = useState('');

  const handleConfirm = () => {
    onConfirm(deletionReason);
  };

  const formatCurrency = (amount: string | number) => {
    const num = typeof amount === 'string' ? parseFloat(amount) : amount;
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: 'GBP'
    }).format(num);
  };

  const formatDate = (dateString: string) => {
    const date = parseDateOnly(dateString);
    return date ? format(date, 'dd/MM/yyyy') : '—';
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'draft': return 'secondary';
      case 'issued': return 'default';
      case 'confirmed': return 'default';
      case 'delivered': return 'default';
      case 'completed': return 'default';
      case 'cancelled': return 'destructive';
      case 'on_hold': return 'secondary';
      default: return 'secondary';
    }
  };

  return (
    <AlertDialog open={isOpen} onOpenChange={onClose}>
      <AlertDialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            Delete Purchase Order
          </AlertDialogTitle>
          <AlertDialogDescription>
            You are about to permanently delete this purchase order. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-4">
          {/* Purchase Order Details */}
          <div className="bg-muted/50 p-4 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-lg">{purchaseOrder.poNumber}</h3>
              <Badge variant={getStatusBadgeVariant(purchaseOrder.status)}>
                {purchaseOrder.status.replace('_', ' ').toUpperCase()}
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">Total Amount:</span>
                <span className="font-bold text-lg text-green-600">
                  {formatCurrency(purchaseOrder.totalAmount)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">Issue Date:</span>
                <span>{purchaseOrder.issueDate ? formatDate(purchaseOrder.issueDate) : 'Not issued'}</span>
              </div>

              {purchaseOrder.project && (
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">Project:</span>
                  <span>{purchaseOrder.project.name} ({purchaseOrder.project.contractNumber})</span>
                </div>
              )}

              {purchaseOrder.supplier && (
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">Supplier:</span>
                  <span>{purchaseOrder.supplier.name}</span>
                </div>
              )}

              {purchaseOrder.requisition && (
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">Requisition:</span>
                  <span>{purchaseOrder.requisition.requisitionNumber}</span>
                </div>
              )}

              {purchaseOrder.depot && (
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">Depot:</span>
                  <span>{purchaseOrder.depot.name}</span>
                </div>
              )}
            </div>
          </div>

          <Separator />

          {/* Warning Message */}
          <div className="bg-destructive/10 border border-destructive/20 p-4 rounded-lg">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-destructive mt-0.5 flex-shrink-0" />
              <div className="space-y-2">
                <h4 className="font-semibold text-destructive">Warning: Permanent Deletion</h4>
                <ul className="text-sm text-destructive/80 space-y-1">
                  <li>• The purchase order will be permanently removed from the system</li>
                  <li>• The related requisition status will revert to "Pending"</li>
                  <li>• All audit trail records will be preserved for compliance</li>
                  <li>• Generated PDFs and email records will remain archived</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Deletion Reason */}
          <div className="space-y-3">
            <Label htmlFor="deletion-reason" className="text-sm font-medium">
              Reason for Deletion <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="deletion-reason"
              placeholder="Please provide a detailed reason for deleting this purchase order..."
              value={deletionReason}
              onChange={(e) => setDeletionReason(e.target.value)}
              className="min-h-[80px] resize-none"
              required
            />
            <p className="text-xs text-muted-foreground">
              This reason will be recorded in the audit trail for compliance purposes.
            </p>
          </div>
        </div>

        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel onClick={onClose} disabled={isDeleting}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={!deletionReason.trim() || isDeleting}
            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
          >
            {isDeleting ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                Deleting...
              </>
            ) : (
              'Delete Purchase Order'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}