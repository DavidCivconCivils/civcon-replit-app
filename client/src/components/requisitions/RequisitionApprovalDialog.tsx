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
import type { ItemCoding } from "./ItemCodingTable";
import ApprovalStageFields from "./ApprovalStageFields";
import ApprovalSummaryStrip from "./ApprovalSummaryStrip";
import QbReadinessNotice from "./QbReadinessNotice";
import { useQbReadiness } from "@/hooks/useQbReadiness";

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

  // QuickBooks would reject the order unless supplier, project and lines are linked/coded.
  const qb = useQbReadiness(requisition, itemCoding, isOpen && (stage === 'financial_controller' || stage === 'final'));
  const blockedByQb = !qb.ready;
  const canFixLinks = can("quickbooks.push") || can("quickbooks.manage");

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
      return `As Financial Controller, check the QuickBooks coding, then approve. It is then sent to Finance to raise the PO.`;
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
    mutationFn: async ({ requisitionId, poNumber, sendToSupplier }: { requisitionId: number, poNumber?: string, sendToSupplier?: boolean }) => {
      // Finance raises the PO manually on an FC-approved requisition; this also completes it.
      if (stage === 'final') {
        if (!poNumber?.trim()) {
          throw new Error('Purchase Order number is required to raise the PO');
        }
        const response = await apiRequest("POST", "/api/purchase-orders", {
          requisitionId,
          poNumber: poNumber.trim(),
          sendToSupplier: sendToSupplier === true,
          ...(itemCoding.length > 0 && { itemCoding }),
        });
        return { purchaseOrder: await response.json(), raisedPo: true, sentToSupplier: sendToSupplier === true };
      }

      const requestBody: Record<string, unknown> = {};

      if (stage === 'contracts') {
        requestBody.status = 'contracts_approved';
      } else if (stage === 'financial_controller') {
        requestBody.status = 'financial_controller_approved';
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
        // The coding may have been corrected here, so reload the lines next time
        queryClient.invalidateQueries({ queryKey: [`/api/requisitions/${requisitionId}/items`] });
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

    if (blockedByQb) return;

    if (stage === 'final' && !poNumber.trim()) {
      toast({
        title: "Error",
        description: "Please enter a purchase order number to raise the PO",
        variant: "destructive",
      });
      return;
    }

    approveMutation.mutate({
      requisitionId,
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
        <DialogContent className="flex max-w-[calc(100vw-1rem)] flex-col gap-0 p-0 sm:max-w-6xl" style={{ overflowY: 'hidden' }}>
          {isLoadingRequisition ? (
            <>
              <DialogHeader className="px-5 pt-5">
                <DialogTitle>Loading Requisition</DialogTitle>
              </DialogHeader>
              <div className="p-8 text-center">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
                <p className="text-muted-foreground">Loading requisition details...</p>
              </div>
            </>
          ) : (
            <>
              <DialogHeader className="gap-1 px-5 pb-3 pr-16 pt-5">
                <DialogTitle className="text-lg">{getDialogTitle()}</DialogTitle>
                <DialogDescription>{getApprovalDescription()}</DialogDescription>
              </DialogHeader>
              {/* Where it is in the approval pipeline and what's next */}
              {requisition && (
                <div className="border-b border-border px-5 pb-3">
                  <ApprovalStepper className="max-w-xl" status={requisition.status === 'processed' ? 'approved' : requisition.status} />
                </div>
              )}
              <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-5 py-4">
                {requisition && <ApprovalSummaryStrip requisition={requisition} />}
                <ApprovalStageFields
                  stage={stage}
                  requisition={requisition}
                  requisitionId={requisitionId}
                  disabled={isLoading}
                  onCodingChange={setItemCoding}
                  poNumber={poNumber}
                  onPoNumberChange={setPoNumber}
                  suggestion={suggestion}
                  isFetchingSuggestion={isFetchingSuggestion}
                  onUseNextNumber={() => void refreshSuggestion()}
                />
                {(stage === 'financial_controller' || stage === 'final') && (
                  <QbReadinessNotice readiness={qb.readiness} canFixLinks={canFixLinks} />
                )}
              </div>
              <DialogFooter className="flex-col-reverse gap-2 border-t border-border bg-background px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:space-x-0">
                <div>
                  {canReject && (
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
                      onClick={handleShowRejectForm}
                      disabled={isLoading}
                    >
                      Reject
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" onClick={handleClose} disabled={isLoading}>
                    Cancel
                  </Button>
                  {stage === 'final' ? (
                    <>
                      <Button variant="secondary" onClick={() => handleApprove(false)} disabled={isLoading || blockedByQb}>
                        {approveMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                        Raise PO
                      </Button>
                      <Button onClick={() => handleApprove(true)} disabled={isLoading || blockedByQb}>
                        {approveMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                        Raise &amp; send to supplier
                      </Button>
                    </>
                  ) : stage && (
                    <Button onClick={() => handleApprove()} disabled={isLoading || blockedByQb}>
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
