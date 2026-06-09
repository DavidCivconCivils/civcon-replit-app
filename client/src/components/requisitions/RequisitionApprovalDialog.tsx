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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Requisition } from "@shared/schema";
import { ApprovalStepper } from "@/components/ui/approval-stepper";

interface RequisitionApprovalDialogProps {
  requisitionId: number | null;
  isOpen: boolean;
  onClose: () => void;
  shouldSendEmail?: boolean;
}

export default function RequisitionApprovalDialog({
  requisitionId,
  isOpen,
  onClose,
  shouldSendEmail = false
}: RequisitionApprovalDialogProps) {
  const [poNumber, setPoNumber] = useState("");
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
  
  // Check user permissions for the new workflow
  const isFinanceOrAdmin = user?.role === 'admin' || user?.role === 'finance' || user?.role === 'financial_controller'; // FC outranks finance — can do final approval
  const isContractsManager = user?.role === 'contracts_manager' || user?.role === 'admin'; // Admin can see everything contracts manager sees
  const isFinancialController = user?.role === 'financial_controller' || user?.role === 'admin'; // FC step — admin can also act as FC (per owner)
  const canApprove = isFinanceOrAdmin || isContractsManager || isFinancialController;
  
  // Fetch requisition data to check if current user is the requester
  const { data: requisition, isLoading: isLoadingRequisition } = useQuery<Requisition>({
    queryKey: ['/api/requisitions', requisitionId],
    queryFn: async () => {
      if (!requisitionId) return null;
      const response = await fetch(`/api/requisitions/${requisitionId}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch requisition: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: requisitionId !== null && isOpen,
  });
  
  // Determine if current user is the requester
  const isRequester = user && requisition ? requisition.requestedById === user.id : false;
  
  // Set dialog title based on user role and requisition status
  const getDialogTitle = () => {
    // For admins, show appropriate workflow based on requisition status
    if (user?.role === 'admin') {
      if (requisition?.status === 'financial_controller_approved') {
        return "Final Approval - Admin";
      } else if (requisition?.status === 'pending') {
        return "Contracts Manager Approval (Admin)";
      } else {
        return "Process Requisition - Admin";
      }
    } else if (user?.role === 'finance') {
      return requisition?.status === 'financial_controller_approved'
        ? "Final Approval - Finance"
        : "Process Requisition - Finance";
    } else if (user?.role === 'contracts_manager') {
      return "Contracts Manager Approval";
    } else if (user?.role === 'financial_controller') {
      return "Financial Controller Approval";
    } else {
      return "Process Your Requisition";
    }
  };
  
  const dialogTitle = getDialogTitle();
  
  // Helper function for approval description
  const getApprovalDescription = () => {
    if (isContractsManager && requisition?.status?.toLowerCase() === 'pending') {
      const roleText = user?.role === 'admin' ? 'Administrator (acting as Contracts Manager)' : 'Contracts Manager';
      return `As ${roleText}, approve this requisition to send it to the Financial Controller for review.`;
    } else if (isFinancialController && requisition?.status?.toLowerCase() === 'contracts_approved') {
      return `As Financial Controller, add a note for the finance team explaining how to allocate this, then approve. A Pending PO is created automatically for Finance to enter into QuickBooks and issue.`;
    } else if (isFinanceOrAdmin && requisition?.status?.toLowerCase() === 'financial_controller_approved') {
      const roleText = user?.role === 'admin' ? 'Administrator' : 'Finance';
      if (shouldSendEmail) {
        return `As ${roleText}, provide a PO number to create the purchase order and email it to the supplier.`;
      }
      return `As ${roleText}, provide a PO number to give final approval and create the purchase order.`;
    } else {
      return "Review this requisition and take appropriate action.";
    }
  };
  
  // Helper function for approval button text
  const getApprovalButtonText = () => {
    if (isContractsManager && requisition?.status?.toLowerCase() === 'pending') {
      return "Approve (Send to Financial Controller)";
    } else if (isFinancialController && requisition?.status?.toLowerCase() === 'contracts_approved') {
      return "Approve (Send to Finance)";
    } else if (isFinanceOrAdmin && requisition?.status?.toLowerCase() === 'financial_controller_approved') {
      // Show different button text based on whether we're sending email or not
      return shouldSendEmail ? "Final Approval & Send PO" : "Final Approval & Create PO";
    } else {
      return "Approve";
    }
  };
  
  const approveMutation = useMutation({
    mutationFn: async ({ requisitionId, poNumber, financialControllerNote }: { requisitionId: number, poNumber?: string, financialControllerNote?: string }) => {
      // Determine the next status based on user role and current status
      let nextStatus: string;
      const requestBody: any = {};

      if (isContractsManager && requisition?.status?.toLowerCase() === 'pending') {
        // Contracts manager approving pending requisition
        nextStatus = 'contracts_approved';
      } else if (isFinancialController && requisition?.status?.toLowerCase() === 'contracts_approved') {
        // Financial controller approving with an allocation note for finance
        nextStatus = 'financial_controller_approved';
        if (!financialControllerNote?.trim()) {
          throw new Error('A note for the finance team is required');
        }
        requestBody.financialControllerNote = financialControllerNote.trim();
      } else if (isFinanceOrAdmin && requisition?.status?.toLowerCase() === 'financial_controller_approved') {
        // Finance approving financial-controller-approved requisition
        nextStatus = 'approved';
        if (!poNumber) {
          throw new Error('Purchase Order number is required for final approval');
        }
        requestBody.poNumber = poNumber;
      } else {
        throw new Error('Invalid approval workflow state');
      }

      requestBody.status = nextStatus;
      
      const response = await apiRequest(
        "PUT",
        `/api/requisitions/${requisitionId}/status`,
        requestBody
      );
      
      const data = await response.json();
      
      // Check if there was an error with duplicate PO number
      if (!response.ok) {
        if (data.error === 'DUPLICATE_PO_NUMBER' || (data.message && data.message.includes('already exists'))) {
          throw new Error(`PO number ${poNumber} is already in use. Please use a different PO number.`);
        }
        throw new Error(data.message || 'Failed to approve requisition');
      }
      
      return data;
    },
    onSuccess: (data) => {
      const newStatus = data.requisition?.status;
      const isContractsApproval = newStatus === 'contracts_approved';
      const isFcApproval = newStatus === 'financial_controller_approved';

      const title = isContractsApproval
        ? "Contracts Approval Completed"
        : isFcApproval
          ? "Financial Controller Approval Completed"
          : "Requisition Approved";
      const description = isContractsApproval
        ? "Requisition approved by Contracts and sent to the Financial Controller for review."
        : isFcApproval
          ? "Requisition approved. A Pending PO with your note has been created for Finance to enter into QuickBooks and issue."
          : "Purchase order has been created successfully.";

      toast({ title, description, variant: "default" });
      
      // Close dialog immediately
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      handleClose();
      
      // Send email in background if requested (asynchronous but with proper error handling)
      // Use ref to ensure we have the latest shouldSendEmail value (fixes closure issue)
      console.log('Checking email send condition:', { 
        shouldSendEmailRef: shouldSendEmailRef.current, 
        hasPurchaseOrder: !!data.purchaseOrder,
        purchaseOrderId: data.purchaseOrder?.id
      });
      
      if (shouldSendEmailRef.current && data.purchaseOrder) {
        console.log('Sending PO email to supplier for PO:', data.purchaseOrder.id);
        // Send email asynchronously with proper error handling
        (async () => {
          try {
            const emailResponse = await apiRequest(
              "POST", 
              `/api/purchase-orders/${data.purchaseOrder.id}/email`
            );
            
            if (emailResponse.ok) {
              const emailData = await emailResponse.json();
              toast({
                title: "Email queued",
                description: `Sending the purchase order to ${emailData.recipientName || 'supplier'} in the background.`,
                variant: "default",
              });

              // Invalidate email status so the indicator updates when the queue finishes
              queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
            } else {
              const errorData = await emailResponse.json().catch(() => ({}));
              console.error('Email response not OK:', emailResponse.status, errorData);
              toast({
                title: "Email failed",
                description: errorData.message || "Failed to send purchase order email.",
                variant: "destructive",
              });
            }
          } catch (error) {
            console.error('Email sending failed:', error);
            toast({
              title: "Email failed",
              description: "Purchase order was created but email sending failed.",
              variant: "destructive",
            });
          }
        })();
      }
    },
    onError: (error: Error) => {
      // Highlight duplicate PO errors specifically
      const isDuplicatePO = error.message.includes('already in use') || error.message.includes('already exists');
      
      toast({
        title: isDuplicatePO ? "Duplicate PO Number" : "Approval failed",
        description: error.message,
        variant: "destructive",
      });
      
      // If it's a duplicate PO error, keep the dialog open and clear the PO field
      if (isDuplicatePO) {
        setPoNumber("");
      }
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
      handleClose();
    },
    onError: (error: Error) => {
      toast({
        title: "Rejection failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleApprove = () => {
    if (!requisitionId) return;

    // Check if PO number is required (only for final finance approval)
    const needsPONumber = isFinanceOrAdmin && requisition?.status === 'financial_controller_approved';
    // Check if a finance note is required (financial controller step)
    const needsFcNote = isFinancialController && requisition?.status === 'contracts_approved';

    if (needsPONumber && !poNumber.trim()) {
      toast({
        title: "Error",
        description: "Please enter a purchase order number for final approval",
        variant: "destructive",
      });
      return;
    }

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
      poNumber: needsPONumber ? poNumber : undefined,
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
    setPoNumber("");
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
                <DialogTitle>{dialogTitle}</DialogTitle>
                <DialogDescription>
                  {isRequester
                    ? "As the requisition creator, you can process this requisition."
                    : getApprovalDescription()}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
            {/* Inline approval pipeline so every approver sees where it is + what's next */}
            {requisition && (
              <div className="rounded-lg border border-border bg-muted/40 px-3 py-3">
                <ApprovalStepper status={requisition.status} />
              </div>
            )}
            {/* Financial Controller: required allocation note for the finance team */}
            {isFinancialController && requisition?.status === 'contracts_approved' && (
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
            {isFinanceOrAdmin && requisition?.status === 'financial_controller_approved' && (requisition as any)?.financialControllerNote && (
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-md">
                <p className="text-sm text-indigo-900">
                  <strong>Allocation note from Financial Controller{(requisition as any)?.financialControllerApprovedByName ? ` (${(requisition as any).financialControllerApprovedByName})` : ''}:</strong>
                </p>
                <p className="text-sm text-indigo-900 mt-1 whitespace-pre-wrap">{(requisition as any).financialControllerNote}</p>
              </div>
            )}
            {/* Show PO number input only for final finance approval */}
            {isFinanceOrAdmin && requisition?.status === 'financial_controller_approved' && (
              <div className="grid gap-2">
                <Label htmlFor="poNumber">Purchase Order Number</Label>
                <Input
                  id="poNumber"
                  placeholder="Enter PO number"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  disabled={isLoading}
                />
              </div>
            )}
            {/* Show status info for contracts manager */}
            {isContractsManager && requisition?.status === 'pending' && (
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
                                                 requisition.status}
              </div>
            )}
          </div>
          <DialogFooter className="flex justify-between sm:justify-between">
            <div>
              {/* Contracts managers, finance, and admin can reject requisitions */}
              {(canApprove) && (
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
              <Button 
                onClick={handleApprove}
                disabled={isLoading}
              >
                {approveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : null}
                {getApprovalButtonText()}
              </Button>
            </div>
          </DialogFooter>
            </>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}