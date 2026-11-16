import { useState, useEffect } from "react";
import { hasFullAccess } from "@shared/permissions";
import { useMutation, useQuery } from "@tanstack/react-query";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { Requisition } from "@shared/schema";
import { ApprovalStepper } from "@/components/ui/approval-stepper";
import { getApiErrorMessage, getRequisitionActions } from "./requisitionHelpers";
import ItemCodingTable, { type ItemCoding } from "./ItemCodingTable";
import SupplierVendorPicker from "./SupplierVendorPicker";
import ProjectCustomerPicker from "./ProjectCustomerPicker";

interface RequisitionApprovalDialogProps {
  requisitionId: number | null;
  isOpen: boolean;
  onClose: () => void;
  startWithReject?: boolean;
}

export default function RequisitionApprovalDialog({
  requisitionId,
  isOpen,
  onClose,
  startWithReject = false,
}: RequisitionApprovalDialogProps) {
  const [poNumber, setPoNumber] = useState("");
  const [financialControllerNote, setFinancialControllerNote] = useState("");
  const [itemCoding, setItemCoding] = useState<ItemCoding[]>([]);
  const [rejectionReason, setRejectionReason] = useState("");
  const [showRejectionForm, setShowRejectionForm] = useState(false);
  const { toast } = useToast();

  const { user } = useAuth();
  const { can } = usePermissions();

  useEffect(() => {
    if (isOpen) setShowRejectionForm(startWithReject);
  }, [isOpen, startWithReject]);

  const { data: requisition, isLoading: isLoadingRequisition } = useQuery<Requisition>({
    queryKey: ['/api/requisitions', requisitionId],
    queryFn: async () => {
      const response = await apiRequest('GET', `/api/requisitions/${requisitionId}`);
      return response.json();
    },
    enabled: requisitionId !== null && isOpen,
    // Always show the live status: another approver may have moved it on since the list loaded.
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const refreshStale = () => {
    queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
  };

  const actions = requisition ? getRequisitionActions(requisition, user, can) : null;
  const stage = actions?.approvalStage ?? null;
  const canReject = actions?.canReject ?? false;

  // Suggests the next PO number in the company's sequence (from QuickBooks and the portal).
  const {
    data: suggestion,
    isFetching: isFetchingSuggestion,
    refetch: refetchSuggestion,
  } = useQuery<{ suggested: string | null; source: 'quickbooks' | 'portal' | null }>({
    queryKey: ['/api/purchase-orders/next-number'],
    queryFn: async () => {
      const response = await apiRequest('GET', '/api/purchase-orders/next-number');
      return response.json();
    },
    enabled: isOpen && stage === 'final',
    staleTime: 0,
    retry: false,
  });

  // Fill the box once the fresh suggestion lands, never over something already typed.
  useEffect(() => {
    if (!isFetchingSuggestion && suggestion?.suggested && !poNumber) {
      setPoNumber(suggestion.suggested);
    }
  }, [suggestion, isFetchingSuggestion, poNumber]);

  const refreshSuggestion = async () => {
    const result = await refetchSuggestion();
    if (result.data?.suggested) setPoNumber(result.data.suggested);
  };

  const getDialogTitle = () => {
    if (stage === 'contracts') return hasFullAccess(user?.role) ? "Contracts Manager Approval (Admin)" : "Contracts Manager Approval";
    if (stage === 'financial_controller') return "Financial Controller Approval";
    if (stage === 'final') return hasFullAccess(user?.role) ? "Raise Purchase Order - Admin" : "Raise Purchase Order";
    return "Review Requisition";
  };

  const getApprovalDescription = () => {
    if (stage === 'contracts') {
      const roleText = hasFullAccess(user?.role) ? 'Administrator (acting as Contracts Manager)' : 'Contracts Manager';
      return `As ${roleText}, approve this requisition to send it to the Financial Controller for review.`;
    }
    if (stage === 'financial_controller') {
      return `As Financial Controller, add a note for the finance team explaining how to allocate this, then approve. It is then sent to Finance to raise the PO.`;
    }
    if (stage === 'final') {
      return `Enter the PO number to raise the purchase order. Use "Raise & send to supplier" to also email it to the supplier.`;
    }
    if (canReject) return "You can reject this requisition, but approving it at this stage is not available to you.";
    return "You have no approval actions available for this requisition at its current stage.";
  };

  const getApprovalButtonText = () => {
    if (stage === 'contracts') return "Approve (Send to Financial Controller)";
    if (stage === 'financial_controller') return "Approve (Send to Finance)";
    return "Final Approval";
  };

  const approveMutation = useMutation({
    mutationFn: async ({ requisitionId, financialControllerNote, poNumber, sendToSupplier }: { requisitionId: number, financialControllerNote?: string, poNumber?: string, sendToSupplier?: boolean }) => {
      // Finance raises the PO manually on an FC-approved requisition; this also completes it.
      if (stage === 'final') {
        if (!poNumber?.trim()) {
          throw new Error('Purchase Order number is required to raise the PO');
        }
        const response = await apiRequest("POST", "/api/purchase-orders", {
          requisitionId,
          poNumber: poNumber.trim(),
          sendToSupplier: sendToSupplier === true,
        });
        return { purchaseOrder: await response.json(), raisedPo: true, sentToSupplier: sendToSupplier === true };
      }

      const requestBody: Record<string, unknown> = {};

      if (stage === 'contracts') {
        requestBody.status = 'contracts_approved';
      } else if (stage === 'financial_controller') {
        if (!financialControllerNote?.trim()) {
          throw new Error('A note for the finance team is required');
        }
        requestBody.status = 'financial_controller_approved';
        requestBody.financialControllerNote = financialControllerNote.trim();
        if (itemCoding.length > 0) requestBody.itemCoding = itemCoding;
      } else {
        throw new Error('You cannot approve this requisition at its current stage');
      }

      const response = await apiRequest("PUT", `/api/requisitions/${requisitionId}/status`, requestBody);
      return response.json();
    },
    onSuccess: (data) => {
      if (data?.raisedPo) {
        const number = data.purchaseOrder?.poNumber || 'Purchase order';
        toast({
          title: "Purchase order raised",
          description: data.sentToSupplier ? `${number} created — being sent to the supplier in the background.` : `${number} created.`,
        });
        queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
        queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
        queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
        handleClose();
        return;
      }
      // CM/FC approvals return the bare requisition.
      const updated = data?.requisition ?? data;
      const newStatus = updated?.status;

      const title = newStatus === 'contracts_approved'
        ? "Contracts Approval Completed"
        : newStatus === 'financial_controller_approved'
          ? "Financial Controller Approval Completed"
          : "Requisition Approved";
      const description = newStatus === 'contracts_approved'
        ? "Requisition approved by Contracts and sent to the Financial Controller for review."
        : newStatus === 'financial_controller_approved'
          ? "Requisition approved and sent to Finance to raise the PO."
          : "Requisition approved.";

      toast({ title, description, variant: "default" });

      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      handleClose();
    },
    onError: (error: Error) => {
      if (/^(403|409):/.test(error.message)) refreshStale();
      toast({
        title: "Approval failed",
        description: getApiErrorMessage(error, "Failed to approve requisition"),
        variant: "destructive",
      });
      // The number was taken (e.g. someone else raised a PO): offer the next free one.
      if (stage === 'final' && /already/i.test(error.message)) void refreshSuggestion();
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ requisitionId, reason }: { requisitionId: number, reason: string }) => {
      const response = await apiRequest(
        "PUT",
        `/api/requisitions/${requisitionId}/status`,
        {
          status: "rejected",
          rejectionReason: reason
        }
      );
      return await response.json();
    },
    onSuccess: () => {
      toast({
        title: "Requisition rejected",
        description: "The requisition has been rejected with a reason.",
        variant: "default",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      handleClose();
    },
    onError: (error: Error) => {
      if (/^(403|409):/.test(error.message)) refreshStale();
      toast({
        title: "Rejection failed",
        description: getApiErrorMessage(error, "Failed to reject requisition"),
        variant: "destructive",
      });
    },
  });

  const handleApprove = (sendToSupplier?: boolean) => {
    if (!requisitionId) return;

    if (stage === 'final' && !poNumber.trim()) {
      toast({
        title: "Error",
        description: "Please enter a purchase order number to raise the PO",
        variant: "destructive",
      });
      return;
    }

    const needsFcNote = stage === 'financial_controller';
    if (needsFcNote && !financialControllerNote.trim()) {
      toast({
        title: "Error",
        description: "Please enter a note for the finance team before approving",
        variant: "destructive",
      });
      return;
    }

    approveMutation.mutate({
      requisitionId,
      financialControllerNote: needsFcNote ? financialControllerNote : undefined,
      poNumber: stage === 'final' ? poNumber : undefined,
      sendToSupplier: stage === 'final' ? sendToSupplier === true : undefined,
    });
  };

  const handleShowRejectForm = () => {
    setShowRejectionForm(true);
  };

  const handleReject = () => {
    if (!requisitionId) return;
    
    if (!rejectionReason.trim()) {
      toast({
        title: "Error",
        description: "Please provide a reason for rejection",
        variant: "destructive",
      });
      return;
    }
    
    rejectMutation.mutate({ requisitionId, reason: rejectionReason });
  };

  const handleClose = () => {
    setPoNumber("");
    queryClient.removeQueries({ queryKey: ['/api/purchase-orders/next-number'] });
    setFinancialControllerNote("");
    setItemCoding([]);
    setRejectionReason("");
    setShowRejectionForm(false);
    onClose();
  };

  const isLoading = approveMutation.isPending || rejectMutation.isPending;

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      {showRejectionForm ? (
        <DialogContent className="sm:max-w-lg max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Reject Requisition</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this requisition. This will be visible to the requester.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="rejectionReason">Rejection Reason</Label>
              <Textarea
                id="rejectionReason"
                placeholder="Enter reason for rejection..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                disabled={isLoading}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter className="flex sm:justify-between">
            <Button 
              variant="outline" 
              onClick={() => setShowRejectionForm(false)}
              disabled={isLoading}
            >
              Back
            </Button>
            <Button 
              onClick={handleReject}
              disabled={isLoading}
              variant="destructive"
            >
              {rejectMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : null}
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : (
        <DialogContent className="sm:max-w-lg max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto">
          {isLoadingRequisition ? (
            <>
              <DialogHeader>
                <DialogTitle>Loading Requisition</DialogTitle>
              </DialogHeader>
              <div className="p-8 text-center">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
                <p className="text-muted-foreground">Loading requisition details...</p>
              </div>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{getDialogTitle()}</DialogTitle>
                <DialogDescription>{getApprovalDescription()}</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
            {/* Inline approval pipeline so every approver sees where it is + what's next */}
            {requisition && (
              <div className="rounded-lg border border-border bg-muted/40 px-3 py-3">
                <ApprovalStepper status={requisition.status === 'processed' ? 'approved' : requisition.status} />
              </div>
            )}
            {/* Financial Controller: required allocation note for the finance team */}
            {stage === 'financial_controller' && (
              <div className="grid gap-2">
                <Label htmlFor="financialControllerNote">Note for Finance Team (how to allocate)</Label>
                <Textarea
                  id="financialControllerNote"
                  placeholder="e.g. Allocate to Project 1234 — CE works, cost code 5500..."
                  value={financialControllerNote}
                  onChange={(e) => setFinancialControllerNote(e.target.value)}
                  disabled={isLoading}
                  rows={4}
                />
                <p className="text-xs text-muted-foreground">This note is required. It is sent to Finance, who reads it before raising the PO.</p>
              </div>
            )}
            {stage === 'financial_controller' && <ProjectCustomerPicker projectId={requisition?.projectId} disabled={isLoading} />}
            {stage === 'financial_controller' && requisitionId !== null && (
              <ItemCodingTable
                requisitionId={requisitionId}
                supplierId={requisition?.supplierId ?? null}
                disabled={isLoading}
                onChange={setItemCoding}
              />
            )}
            {stage === 'final' && (
              <div className="grid gap-2">
                <Label htmlFor="poNumber">Purchase Order Number</Label>
                <Input
                  id="poNumber"
                  placeholder="Enter the PO number"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  disabled={isLoading}
                  maxLength={50}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {isFetchingSuggestion
                      ? "Looking up the next number…"
                      : suggestion?.suggested
                        ? `Suggested from ${suggestion.source === 'quickbooks' ? 'QuickBooks' : 'the portal'} (next after the latest PO). You can change it.`
                        : "No previous PO number found to continue from."}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2"
                    onClick={() => void refreshSuggestion()}
                    disabled={isLoading || isFetchingSuggestion}
                  >
                    Use next number
                  </Button>
                </div>
              </div>
            )}
            {stage === 'final' && <ProjectCustomerPicker projectId={requisition?.projectId} disabled={isLoading} />}
            {stage === 'final' && <SupplierVendorPicker supplierId={requisition?.supplierId} disabled={isLoading} />}
            {/* Finance/Admin: show the Financial Controller's allocation note read-only */}
            {requisition?.status === 'financial_controller_approved' && (requisition as any)?.financialControllerNote && (
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-md">
                <p className="text-sm text-indigo-900">
                  <strong>Allocation note from Financial Controller{(requisition as any)?.financialControllerApprovedByName ? ` (${(requisition as any).financialControllerApprovedByName})` : ''}:</strong>
                </p>
                <p className="text-sm text-indigo-900 mt-1 whitespace-pre-wrap">{(requisition as any).financialControllerNote}</p>
              </div>
            )}
            {/* Show status info for contracts manager */}
            {stage === 'contracts' && (
              <div className="p-3 bg-blue-50 rounded-md">
                <p className="text-sm text-blue-800">
                  <strong>Contracts Manager Approval:</strong> Approving this requisition will send it to the Financial Controller for review.
                </p>
              </div>
            )}
            {/* Show current status */}
            {requisition && (
              <div className="text-sm text-muted-foreground">
                <strong>Current Status:</strong> {requisition.status === 'pending' ? 'Pending Contracts Approval' :
                                                 requisition.status === 'contracts_approved' ? 'Awaiting Financial Controller Review' :
                                                 requisition.status === 'financial_controller_approved' ? 'Awaiting Finance Approval' :
                                                 requisition.status === 'processed' ? 'PO Issued' :
                                                 requisition.status}
              </div>
            )}
          </div>
          <DialogFooter className="flex justify-between sm:justify-between">
            <div>
              {canReject && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={handleShowRejectForm}
                  disabled={isLoading}
                >
                  Reject
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-2 justify-end">
              <Button 
                variant="outline" 
                onClick={handleClose}
                disabled={isLoading}
              >
                Cancel
              </Button>
              {stage === 'final' ? (
                <>
                  <Button variant="secondary" onClick={() => handleApprove(false)} disabled={isLoading}>
                    {approveMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                    Raise PO
                  </Button>
                  <Button onClick={() => handleApprove(true)} disabled={isLoading}>
                    {approveMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                    Raise &amp; send to supplier
                  </Button>
                </>
              ) : stage && (
                <Button onClick={() => handleApprove()} disabled={isLoading}>
                  {approveMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                  {getApprovalButtonText()}
                </Button>
              )}
            </div>
          </DialogFooter>
            </>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}