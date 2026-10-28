// Purchase order workflow: raise, issue, edit, delete.
import { type Express } from "express";
import { storage, NotInCompanyError } from "../storage";
import { vendorForRequisition } from "../pdfData";
import { can } from "@shared/permissions";
import { isAuthenticated } from "../auth";
import { z, ZodError } from "zod";
import { sumItemTotals, type InsertRequisition } from "@shared/schema";
import { fromZodError } from "zod-validation-error";
import { inTransaction } from "../dbTransaction";
import { invalidateCache } from "../middleware/caching";
import { ukDateString, getClientIp } from "./shared";

export function registerPurchaseOrderActionsRoutes(app: Express) {
  // Raise the Pending PO for a Financial-Controller-approved requisition that doesn't
  // have one (normally it is created automatically at FC approval). Sending it to the
  // supplier happens after Finance issues it.
  app.post('/api/purchase-orders', isAuthenticated, async (req: any, res) => {
    try {
      if (!can(req.user.role, 'managePurchaseOrders')) {
        return res.status(403).json({ message: "Only finance and admin team members can create purchase orders" });
      }

      const { requisitionId, orderNumber } = z.object({
        requisitionId: z.coerce.number().int().positive(),
        orderNumber: z.string().trim().max(50).optional(),
      }).parse(req.body);

      const requisition = await storage.getRequisition(requisitionId);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      if (requisition.status !== 'financial_controller_approved') {
        return res.status(409).json({ message: "A purchase order can only be raised once the Financial Controller has approved the requisition" });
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

      let purchaseOrder;
      try {
        purchaseOrder = await storage.createPurchaseOrder({
          requisitionId,
          orderNumber: orderNumber || null,
          status: 'pending',
          financialControllerNote: requisition.financialControllerNote,
          totalAmount: requisition.totalAmount,
        } as any);
      } catch (error: any) {
        if (typeof error?.message === 'string' && error.message.includes('already has a purchase order')) {
          return res.status(409).json({ message: error.message });
        }
        throw error;
      }

      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/dashboard');
      invalidateCache('/api/requisitions');
      res.status(201).json(purchaseOrder);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating purchase order:", error);
      res.status(500).json({ message: "Failed to create purchase order" });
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

      if (!can(req.user.role, 'managePurchaseOrders')) {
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

      if (!can(req.user.role, 'managePurchaseOrders')) {
        return res.status(403).json({ message: "Only admin and finance users can update purchase orders" });
      }

      // Number, issue details and amounts are server-controlled; issuing goes
      // through POST /issue so the requisition and audit trail stay consistent.
      const updateSchema = z.object({
        projectId: z.coerce.number().int().positive().optional(),
        orderNumber: z.string().trim().max(50).nullable().optional(),
        status: z.enum(["pending", "cancelled"]).optional(),
        items: z.array(z.object({
          description: z.string().trim().min(1),
          quantity: z.coerce.number().positive(),
          unit: z.string().trim().min(1),
          unitPrice: z.coerce.number().min(0),
        })).min(1).optional(),
      });

      const validatedData = updateSchema.parse(req.body);

      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      if (purchaseOrder.status !== 'pending') {
        return res.status(409).json({ message: `Only pending purchase orders can be edited (this one is ${purchaseOrder.status}).` });
      }

      const items = validatedData.items?.map(item => ({
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        unitPrice: item.unitPrice,
        totalPrice: Math.round(item.quantity * item.unitPrice * 100) / 100,
      }));
      const totalAmount = items ? sumItemTotals(items) : undefined;

      const updatedOrder = await inTransaction(async () => {
        const requisitionUpdate: Partial<InsertRequisition> = {};
        if (validatedData.projectId) {
          requisitionUpdate.projectId = validatedData.projectId;
          // The old delivery address belongs to the old project.
          requisitionUpdate.projectDeliveryAddressId = null;
        }
        if (totalAmount) requisitionUpdate.totalAmount = totalAmount;
        if (validatedData.status === 'cancelled') requisitionUpdate.status = 'cancelled';
        if (Object.keys(requisitionUpdate).length > 0) {
          await storage.updateRequisition(purchaseOrder.requisitionId, requisitionUpdate);
        }
        if (items) await storage.replaceRequisitionItems(purchaseOrder.requisitionId, items);

        const updated = await storage.transitionPurchaseOrderStatus(id, 'pending', {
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
            projectChanged: !!validatedData.projectId,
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
      res.json(updatedOrder);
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
      if (user?.role !== 'admin' && user?.role !== 'financial_controller') {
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
