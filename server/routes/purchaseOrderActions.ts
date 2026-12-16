// Purchase order workflow: raise, issue, edit, delete.
import { type Express } from "express";
import { storage, NotInCompanyError } from "../storage";
import { vendorForRequisition } from "../pdfData";
import { isAuthenticated } from "../auth";
import { z, ZodError } from "zod";
import { sumItemTotals, isProjectClosedForOrdering, type InsertRequisition } from "@shared/schema";
import { fromZodError } from "zod-validation-error";
import { inTransaction } from "../dbTransaction";
import { invalidateCache } from "../middleware/caching";
import { ukDateString, getClientIp } from "./shared";
import { sendNewPurchaseOrderEmails } from "./purchaseOrderNewEmails";
import { can } from "../permissions";
import { qbVendorChoiceSchema, withoutCoding, itemCodingSchema } from "../quickbooksCoding";
import { applyQbVendorChoice, saveItemCoding } from "../repositories/quickbooksSync";
import { canCodeForQuickBooks } from "../quickbooksEditAccess";
import { syncPurchaseOrderToQuickBooks } from "../quickbooksPurchaseOrders";
import { updateQuickBooksPurchaseOrder } from "../quickbooksPoUpdate";
import { qbBlockResponse, qbEditedLinesBlock } from "../quickbooksReadiness";
import { suggestNextPoNumber, poNumberUsedInQuickBooks } from "../quickbooksPoNumber";

const qbCodeId = z.string().trim().min(1).max(50).nullable().optional();

export function registerPurchaseOrderActionsRoutes(app: Express) {
  // The next PO number in this company's sequence, from QuickBooks and the portal.
  app.get('/api/purchase-orders/next-number', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'purchase_orders.create'))) {
        return res.status(403).json({ message: "Only finance and admin team members can create purchase orders" });
      }
      res.set('Cache-Control', 'no-store');
      res.json(await suggestNextPoNumber());
    } catch (error) {
      console.error("Error suggesting PO number:", error);
      res.status(500).json({ message: "Failed to suggest a PO number" });
    }
  });

  // Finance raises the PO manually for a Financial-Controller-approved requisition,
  // entering the real PO number. "Submit PO" (sendToSupplier: false) only records it;
  // "Submit & send to supplier" also emails it, in the background.
  app.post('/api/purchase-orders', isAuthenticated, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.id);
      if (!user || !(await can(user, 'purchase_orders.create'))) {
        return res.status(403).json({ message: "Only finance and admin team members can create purchase orders" });
      }

      const body = z.object({
        requisitionId: z.coerce.number().int().positive(),
        poNumber: z.string().trim().min(1, "Please enter the PO number").max(50),
        issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Issue date must be a date").optional(),
        orderNumber: z.string().trim().max(50).optional(),
        sendToSupplier: z.boolean().optional(),
        // Finance's corrections to the Financial Controller's QuickBooks coding.
        itemCoding: itemCodingSchema.optional(),
      }).parse(req.body);
      const itemCoding = body.itemCoding ?? [];
      // Defaults to sending, to preserve older callers.
      const sendToSupplier = body.sendToSupplier !== false;

      const requisition = await storage.getRequisition(body.requisitionId);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      // A PO can only be raised after the Financial Controller has approved.
      if (requisition.status?.toLowerCase() !== 'financial_controller_approved') {
        return res.status(400).json({
          message: "This requisition must be approved by the Financial Controller before a purchase order can be raised.",
        });
      }

      // Block PO creation against a completed project. This also catches requisitions
      // that were raised before the project was closed.
      const project = await storage.getProject(requisition.projectId);
      if (!project) {
        return res.status(404).json({ message: "Project not found" });
      }
      if (isProjectClosedForOrdering(project.status)) {
        return res.status(400).json({
          message: `Cannot raise a purchase order: project "${project.name}" is completed.`
        });
      }

      if (requisition.subcontractorId) {
        const compliance = await storage.getSubcontractorComplianceStatus(requisition.subcontractorId);
        if (!compliance.compliant) {
          return res.status(400).json({
            message: "Cannot create purchase order: subcontractor has expired compliance items",
            issues: compliance.issues
          });
        }
      }

      const notReady = await qbBlockResponse(requisition, itemCoding, "raised as a purchase order");
      if (notReady) return res.status(400).json(notReady);

      // Someone may have keyed this number straight into QuickBooks.
      if (await poNumberUsedInQuickBooks(body.poNumber)) {
        return res.status(400).json({
          message: `Purchase Order number ${body.poNumber} is already used in QuickBooks. Please use a different PO number.`,
          error: 'DUPLICATE_PO_NUMBER',
        });
      }

      const issuerName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
      const now = new Date();
      // The PO and the requisition's move to "processed" happen together, and only if the
      // requisition is still FC-approved; the total always comes from the requisition.
      let purchaseOrder;
      try {
        purchaseOrder = await inTransaction(async () => {
          await saveItemCoding(requisition.id, itemCoding);
          const created = await storage.createPurchaseOrder({
            requisitionId: requisition.id,
            poNumber: body.poNumber,
            orderNumber: body.orderNumber || null,
            status: 'issued',
            approvedById: user.id,
            approvedByName: issuerName,
            issuedById: user.id,
            issuedByName: issuerName,
            issuedAt: now,
            issueDate: body.issueDate ?? ukDateString(now),
            financialControllerNote: requisition.financialControllerNote,
            totalAmount: requisition.totalAmount,
          } as any);
          const moved = await storage.transitionRequisitionStatus(requisition.id, ['financial_controller_approved'], { status: 'processed' });
          if (!moved) throw new Error('This requisition already has a purchase order');
          return created;
        });
      } catch (error: any) {
        if (typeof error?.message === 'string' && error.message.includes('already exists')) {
          return res.status(400).json({ message: error.message, error: 'DUPLICATE_PO_NUMBER' });
        }
        if (typeof error?.message === 'string' && error.message.includes('already has a purchase order')) {
          return res.status(409).json({ message: error.message });
        }
        throw error;
      }

      // Respond immediately: the UI never waits on PDF generation or email delivery.
      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/dashboard');
      invalidateCache('/api/requisitions');
      res.status(201).json(purchaseOrder);

      // Send to QuickBooks in the background too. The outcome (sent / failed / skipped) is
      // recorded on the PO, so Finance can see and retry it; it never affects the PO itself.
      const createdPoId = purchaseOrder.id;
      void syncPurchaseOrderToQuickBooks(createdPoId).catch((bgErr) => {
        console.error(`Background QuickBooks send failed for PO ${createdPoId}:`, bgErr);
      });

      if (sendToSupplier) {
        const po = purchaseOrder;
        // Fire-and-forget, inside the request's company context. Failures are logged only.
        void sendNewPurchaseOrderEmails(po, requisition, project, user).catch((bgErr) => {
          console.error(`Background PO email failed for ${po.poNumber}:`, bgErr);
        });
      }
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating purchase order:", error);
      if (!res.headersSent) {
        res.status(500).json({ message: "Failed to create purchase order" });
      }
    }
  });
  // Update purchase order
  // Issue a Pending PO (finance/admin): Finance has keyed the item into QuickBooks and is
  // now issuing the PO. pending → issued, and the linked requisition is completed.
  app.post('/api/purchase-orders/:id/issue', isAuthenticated, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      if (!(await can(req.user, 'purchase_orders.issue'))) {
        return res.status(403).json({ message: "Only admin and finance users can issue purchase orders" });
      }

      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }

      if (purchaseOrder.status !== 'pending') {
        return res.status(400).json({
          message: `Only pending purchase orders can be issued (current status: ${purchaseOrder.status}).`
        });
      }

      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (!requisition || !['financial_controller_approved', 'approved'].includes(requisition.status)) {
        return res.status(409).json({ message: "The requisition for this PO is no longer approved, so the PO can't be issued" });
      }

      // Insurance may have lapsed since the requisition was approved.
      if (requisition.subcontractorId) {
        const compliance = await storage.getSubcontractorComplianceStatus(requisition.subcontractorId);
        if (!compliance.compliant) {
          return res.status(400).json({
            message: "Cannot issue purchase order: subcontractor has expired compliance items",
            issues: compliance.issues
          });
        }
      }

      const notReady = await qbBlockResponse(requisition, [], "issued");
      if (notReady) return res.status(400).json(notReady);

      const issuerName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email;
      const now = new Date();

      const updatedOrder = await inTransaction(async () => {
        const issued = await storage.transitionPurchaseOrderStatus(id, 'pending', {
          status: 'issued',
          issuedById: req.user.id,
          issuedByName: issuerName,
          issuedAt: now,
          issueDate: ukDateString(now),
        });
        if (issued) {
          await storage.updateRequisition(requisition.id, { status: 'processed' });
        }
        return issued;
      });

      if (!updatedOrder) {
        return res.status(409).json({ message: "This purchase order was already issued or changed by someone else" });
      }

      // Log the issue event.
      try {
        const project = requisition ? await storage.getProject(requisition.projectId) : undefined;
        const supplier = requisition ? await vendorForRequisition(requisition) : undefined;
        await storage.createSystemLog({
          userId: req.user.id,
          userName: issuerName,
          userEmail: req.user.email,
          action: 'purchase_order_issued',
          entityType: 'purchase_order',
          entityId: updatedOrder.id,
          entityNumber: updatedOrder.poNumber,
          details: {
            requisitionNumber: requisition?.requisitionNumber,
            projectName: project?.name,
            supplierName: supplier?.name,
            totalAmount: updatedOrder.totalAmount
          },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined
        });
      } catch (logError) {
        console.error("Error logging PO issue:", logError);
      }

      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/requisitions');
      invalidateCache('/api/dashboard');
      res.json(updatedOrder);

      // Same background send as a newly raised PO.
      void syncPurchaseOrderToQuickBooks(updatedOrder.id).catch((bgErr) => {
        console.error(`Background QuickBooks send failed for PO ${updatedOrder.id}:`, bgErr);
      });
    } catch (error) {
      console.error("Error issuing purchase order:", error);
      res.status(500).json({ message: "Failed to issue purchase order" });
    }
  });
  app.put('/api/purchase-orders/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      if (!(await can(req.user, 'purchase_orders.edit'))) {
        return res.status(403).json({ message: "Only admin and finance users can update purchase orders" });
      }

      // Number, issue details and amounts are server-controlled; issuing goes
      // through POST /issue so the requisition and audit trail stay consistent.
      const updateSchema = z.object({
        projectId: z.coerce.number().int().positive().optional(),
        supplierId: z.coerce.number().int().positive().optional(),
        orderNumber: z.string().trim().max(50).nullable().optional(),
        status: z.enum(["pending", "issued", "confirmed", "delivered", "completed", "cancelled", "on_hold"]).optional(),
        items: z.array(z.object({
          description: z.string().trim().min(1),
          quantity: z.coerce.number().positive(),
          unit: z.string().trim().min(1),
          unitPrice: z.coerce.number().min(0),
          qbItemId: qbCodeId,
          qbAccountId: qbCodeId,
          qbClassId: qbCodeId,
          qbTaxCodeId: qbCodeId,
        })).min(1).optional(),
        qbVendor: qbVendorChoiceSchema,
      });

      const validatedData = updateSchema.parse(req.body);

      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      if (purchaseOrder.status === 'cancelled') {
        return res.status(409).json({ message: "Cancelled purchase orders can't be edited." });
      }
      // Issuing a pending PO goes through POST /issue so the requisition and audit trail stay consistent.
      if (purchaseOrder.status === 'pending' && validatedData.status && !['pending', 'cancelled'].includes(validatedData.status)) {
        return res.status(400).json({ message: "Issue a pending purchase order with the Issue PO action." });
      }

      const currentRequisition = await storage.getRequisition(purchaseOrder.requisitionId);
      const supplierChanged = !!validatedData.supplierId && validatedData.supplierId !== currentRequisition?.supplierId;
      if (supplierChanged && currentRequisition?.subcontractorId) {
        return res.status(400).json({ message: "Subcontractor orders don't have a supplier to change." });
      }

      // The edit screen always sends the project, so only a different one is a change.
      const projectChanged = !!validatedData.projectId && validatedData.projectId !== currentRequisition?.projectId;
      if (projectChanged) {
        if (!(await can(req.user, 'purchase_orders.change_project'))) {
          return res.status(403).json({ message: "Only the Finance Team and Financial Controller can change a purchase order's project." });
        }
        const project = await storage.getProject(validatedData.projectId!);
        if (project && isProjectClosedForOrdering(project.status)) {
          return res.status(400).json({ message: `Cannot move this purchase order: project "${project.name}" is completed.` });
        }
      }

      const canCode = await canCodeForQuickBooks(req.user);
      const items = validatedData.items?.map(item => {
        const line = { ...item, totalPrice: Math.round(item.quantity * item.unitPrice * 100) / 100 };
        return canCode ? line : withoutCoding(line);
      });
      const totalAmount = items ? sumItemTotals(items) : undefined;

      // Don't let an edit leave a line QuickBooks would reject. Orders entered by hand are
      // left alone, as is cancelling.
      const goesToQuickBooks = purchaseOrder.qbSyncStatus !== 'manual' && validatedData.status !== 'cancelled';
      if (items && goesToQuickBooks && currentRequisition) {
        const notReady = await qbEditedLinesBlock(currentRequisition, items);
        if (notReady) return res.status(400).json(notReady);
      }

      const updatedOrder = await inTransaction(async () => {
        const requisitionUpdate: Partial<InsertRequisition> = {};
        if (projectChanged) {
          requisitionUpdate.projectId = validatedData.projectId;
          // The old delivery address belongs to the old project.
          requisitionUpdate.projectDeliveryAddressId = null;
        }
        if (supplierChanged) {
          // The old depot belongs to the old supplier; updateRequisition also drops the one-off QuickBooks supplier.
          requisitionUpdate.supplierId = validatedData.supplierId;
          requisitionUpdate.supplierDepotId = null;
        }
        if (totalAmount) requisitionUpdate.totalAmount = totalAmount;
        if (validatedData.status === 'cancelled') requisitionUpdate.status = 'cancelled';
        if (Object.keys(requisitionUpdate).length > 0) {
          await storage.updateRequisition(purchaseOrder.requisitionId, requisitionUpdate);
        }
        if (items) await storage.replaceRequisitionItems(purchaseOrder.requisitionId, items);
        if (canCode && validatedData.qbVendor !== undefined) {
          const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
          await applyQbVendorChoice(purchaseOrder.requisitionId, requisition?.supplierId ?? null, validatedData.qbVendor);
        }

        // Only applies if nobody changed the PO's status in the meantime.
        const updated = await storage.transitionPurchaseOrderStatus(id, purchaseOrder.status, {
          ...(validatedData.orderNumber !== undefined ? { orderNumber: validatedData.orderNumber } : {}),
          ...(validatedData.status ? { status: validatedData.status } : {}),
          ...(totalAmount ? { totalAmount } : {}),
        });
        if (!updated) return undefined;

        await storage.createPurchaseOrderAuditTrail({
          purchaseOrderId: id,
          poNumber: purchaseOrder.poNumber,
          requisitionId: purchaseOrder.requisitionId,
          action: validatedData.status === 'cancelled' ? 'cancelled' : 'updated',
          actionDetails: {
            previousTotal: purchaseOrder.totalAmount,
            newTotal: updated.totalAmount,
            projectChanged,
            ...(projectChanged && { previousProjectId: currentRequisition?.projectId ?? null, newProjectId: validatedData.projectId }),
            supplierChanged,
            ...(supplierChanged && { previousSupplierId: currentRequisition?.supplierId ?? null, newSupplierId: validatedData.supplierId }),
            itemsReplaced: !!items,
          },
          performedBy: req.user.id,
          performedByName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
          ipAddress: getClientIp(req),
          userAgent: req.get('User-Agent'),
        });
        return updated;
      });
      if (!updatedOrder) {
        return res.status(409).json({ message: "This purchase order was changed by someone else. Refresh and try again." });
      }

      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/requisitions');
      invalidateCache('/api/dashboard');
      if (validatedData.qbVendor?.linkSupplier || supplierChanged) invalidateCache('/api/suppliers');
      // Waited for, so whoever saved hears at once if QuickBooks didn't take the change.
      const quickbooksUpdate = updatedOrder.qbPoId ? await updateQuickBooksPurchaseOrder(updatedOrder.id) : undefined;
      res.json({ ...updatedOrder, quickbooksUpdate });

      // An issued PO that isn't in QuickBooks yet is sent again with the fixes, in the
      // background, so a stale "rejected" flag clears itself (the list refreshes over the socket).
      if (canCode && updatedOrder.status === 'issued' && !updatedOrder.qbPoId && updatedOrder.qbSyncStatus !== 'manual') {
        void syncPurchaseOrderToQuickBooks(updatedOrder.id).catch((bgErr) => {
          console.error(`Background QuickBooks send failed for PO ${updatedOrder.id}:`, bgErr);
        });
      }
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      if (error instanceof NotInCompanyError) {
        return res.status(400).json({ message: error.message });
      }
      console.error("Error updating purchase order:", error);
      res.status(500).json({ message: "Failed to update purchase order" });
    }
  });
  // Delete a purchase order with audit trail
  app.delete('/api/purchase-orders/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.id || req.user.claims?.sub;
      const user = await storage.getUser(userId);
      
      // Check if user is admin or financial_controller (FC has admin-level delete; finance cannot delete)
      if (!user || !(await can(user, 'purchase_orders.delete'))) {
        return res.status(403).json({ message: "Only admin users can delete purchase orders" });
      }

      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      if (!reason) {
        return res.status(400).json({ message: "Deletion reason is required" });
      }

      // Get the purchase order first to verify it exists
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }

      // Get user info for audit trail
      const userInfo = {
        userId: user.id,
        userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        ipAddress: getClientIp(req),
        userAgent: req.get('User-Agent')
      };

      // Delete the purchase order with audit trail
      const deleted = await storage.deletePurchaseOrder(id, reason, userInfo);
      if (!deleted) {
        return res.status(500).json({ message: "Failed to delete purchase order" });
      }

      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/requisitions');
      invalidateCache('/api/dashboard');
      res.json({ 
        message: "Purchase order deleted successfully",
        auditTrail: {
          action: 'deleted',
          performedBy: userInfo.userName,
          reason: reason,
          timestamp: new Date().toISOString()
        }
      });
    } catch (error) {
      console.error("Error deleting purchase order:", error);
      res.status(500).json({ message: "Failed to delete purchase order" });
    }
  });
}
