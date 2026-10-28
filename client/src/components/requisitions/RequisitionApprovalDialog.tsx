import { useState, useEffect, useRef } from "react";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Requisition } from "@shared/schema";
import { ApprovalStepper } from "@/components/ui/approval-stepper";
import { getApiErrorMessage, getRequisitionActions } from "./requisitionHelpers";

interface RequisitionApprovalDialogProps {
  requisitionId: number | null;
  isOpen: boolean;
  onClose: () => void;
  shouldSendEmail?: boolean;
  startWithReject?: boolean;
}

export default function RequisitionApprovalDialog({
  requisitionId,
  isOpen,
  onClose,
  shouldSendEmail = false,
  startWithReject = false,
}: RequisitionApprovalDialogProps) {
  const [financialControllerNote, setFinancialControllerNote] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [showRejectionForm, setShowRejectionForm] = useState(false);
  const { toast } = useToast();

  // Use a ref to always have access to the latest shouldSendEmail value in callbacks
  const shouldSendEmailRef = useRef(shouldSendEmail);
  useEffect(() => {
    shouldSendEmailRef.current = shouldSendEmail;
  }, [shouldSendEmail]);
  const { user } = useAuth();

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
  });

  const actions = requisition ? getRequisitionActions(requisition, user) : null;
  const stage = actions?.approvalStage ?? null;
  const canReject = actions?.canReject ?? false;

  const getDialogTitle = () => {
    if (stage === 'contracts') return user?.role === 'admin' ? "Contracts Manager Approval (Admin)" : "Contracts Manager Approval";
    if (stage === 'financial_controller') return "Financial Controller Approval";
    if (stage === 'final') return user?.role === 'admin' ? "Final Approval - Admin" : "Final Approval";
    return "Review Requisition";
  };

  const getApprovalDescription = () => {
    if (stage === 'contracts') {
      const roleText = user?.role === 'admin' ? 'Administrator (acting as Contracts Manager)' : 'Contracts Manager';
      return `As ${roleText}, approve this requisition to send it to the Financial Controller for review.`;
    }
    if (stage === 'financial_controller') {
      return `As Financial Controller, add a note for the finance team explaining how to allocate this, then approve. A Pending PO is created automatically for Finance to enter into QuickBooks and issue.`;
    }
    if (stage === 'final') {
      return shouldSendEmail
        ? "Give final approval and email the purchase order to the supplier."
        : "Give final approval to this requisition.";
    }
    if (canReject) return "You can reject this requisition, but approving it at this stage is not available to you.";
    return "You have no approval actions available for this requisition at its current stage.";
  };

  const getApprovalButtonText = () => {
    if (stage === 'contracts') return "Approve (Send to Financial Controller)";
    if (stage === 'financial_controller') return "Approve (Send to Finance)";
    return shouldSendEmail ? "Final Approval & Send PO" : "Final Approval";
  };

  const approveMutation = useMutation({
    mutationFn: async ({ requisitionId, financialControllerNote }: { requisitionId: number, financialControllerNote?: string }) => {
      const requestBody: Record<string, string> = {};

      if (stage === 'contracts') {
        requestBody.status = 'contracts_approved';
      } else if (stage === 'financial_controller') {
        if (!financialControllerNote?.trim()) {
          throw new Error('A note for the finance team is required');
        }
        requestBody.status = 'financial_controller_approved';
        requestBody.financialControllerNote = financialControllerNote.trim();
      } else if (stage === 'final') {
        requestBody.status = 'approved';
      } else {
        throw new Error('You cannot approve this requisition at its current stage');
      }

      const response = await apiRequest("PUT", `/api/requisitions/${requisitionId}/status`, requestBody);
      return response.json();
    },
    onSuccess: (data) => {
      // CM/FC approvals return the bare requisition; final approval returns { requisition, purchaseOrder }.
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
          ? "Requisition approved. A Pending PO with your note has been created for Finance to enter into QuickBooks and issue."
          : data?.purchaseOrder?.poNumber
            ? `Final approval given. Purchase order ${data.purchaseOrder.poNumber} is ready to issue.`
            : "Final approval given.";

      toast({ title, description, variant: "default" });

      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      handleClose();

      if (shouldSendEmailRef.current && data?.purchaseOrder) {
        (async () => {
          try {
            const emailResponse = await apiRequest("POST", `/api/purchase-orders/${data.purchaseOrder.id}/email`);
            const emailData = await emailResponse.json();
            toast({
              title: "Email queued",
              description: `Sending the purchase order to ${emailData.recipientName || 'supplier'} in the background.`,
              variant: "default",
            });
            queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
          } catch (error) {
            toast({
              title: "Email failed",
              description: getApiErrorMessage(error, "Purchase order was created but email sending failed."),
              variant: "destructive",
            });
          }
        })();
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Approval failed",
        description: getApiErrorMessage(error, "Failed to approve requisition"),
        variant: "destructive",
      });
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
      toast({
        title: "Rejection failed",
        description: getApiErrorMessage(error, "Failed to reject requisition"),
        variant: "destructive",
      });
    },
  });

  const handleApprove = () => {
    if (!requisitionId) return;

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
    setFinancialControllerNote("");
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
                <p className="text-xs text-muted-foreground">This note is required. Approving creates a Pending PO carrying this note, which Finance reads before entering the item into QuickBooks and issuing the PO.</p>
              </div>
            )}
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
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                onClick={handleClose}
                disabled={isLoading}
              >
                Cancel
              </Button>
              {stage && (
              <Button 
                onClick={handleApprove}
                disabled={isLoading}
              >
                {approveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : null}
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