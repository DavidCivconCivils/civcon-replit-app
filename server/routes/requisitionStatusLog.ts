// System-log entries for requisition status changes and the PO changes they cause.
import type { Requisition } from "@shared/schema";
import { storage } from "../storage";
import { vendorForRequisition } from "../pdfData";

const STATUS_ACTIONS: Record<string, string> = {
  contracts_approved: 'requisition_contracts_approved',
  financial_controller_approved: 'requisition_financial_controller_approved',
  approved: 'requisition_approved',
  rejected: 'requisition_rejected',
  cancelled: 'requisition_cancelled',
};

interface StatusChange {
  requisition: Requisition;
  status: string;
  rejectionReason: string;
  financialControllerNote: string;
  createdPo?: { id: number; poNumber: string; totalAmount: string } | null;
  cancelledPo?: { id: number; poNumber: string } | null;
}

// Best effort: a logging failure never undoes or fails the status change.
export async function logStatusChange(req: any, change: StatusChange): Promise<void> {
  const { requisition, status, rejectionReason, financialControllerNote, createdPo, cancelledPo } = change;
  const userName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email;
  const base = {
    userId: req.user.id,
    userName,
    userEmail: req.user.email,
    ipAddress: req.ip || 'unknown',
    userAgent: req.headers['user-agent'] || undefined,
  };
  try {
    const project = await storage.getProject(requisition.projectId);
    const supplier = await vendorForRequisition(requisition);
    const po = createdPo ?? cancelledPo;
    if (po) {
      await storage.createSystemLog({
        ...base,
        action: createdPo ? 'purchase_order_pending_created' : 'purchase_order_cancelled',
        entityType: 'purchase_order',
        entityId: po.id,
        entityNumber: po.poNumber,
        details: createdPo ? {
          requisitionNumber: requisition.requisitionNumber,
          projectName: project?.name,
          supplierName: supplier?.name,
          totalAmount: createdPo.totalAmount,
          financialControllerNote,
        } : {
          requisitionNumber: requisition.requisitionNumber,
          projectName: project?.name,
          reason: status === 'rejected' ? rejectionReason : 'Requisition cancelled',
          requisitionStatus: status,
        },
      });
    }
    await storage.createSystemLog({
      ...base,
      action: STATUS_ACTIONS[status] ?? 'requisition_status_changed',
      entityType: 'requisition',
      entityId: requisition.id,
      entityNumber: requisition.requisitionNumber,
      details: {
        previousStatus: requisition.status,
        newStatus: status,
        projectName: project?.name,
        supplierName: supplier?.name,
        totalAmount: requisition.totalAmount,
        rejectionReason: rejectionReason || undefined,
        financialControllerNote: status === 'financial_controller_approved' ? financialControllerNote : undefined,
      },
    });
  } catch (logError) {
    console.error("Error logging requisition status change:", logError);
  }
}
