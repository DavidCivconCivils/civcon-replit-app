// Purchase orders: list, detail, PDF/WCS/Excel export, email status, audit trail.
import { type Express } from "express";
import { storage } from "../storage";
import { vendorForRequisition, requesterForRequisition, approverForPurchaseOrder } from "../pdfData";
import { isAuthenticated } from "../auth";
import { generatePDF } from "../pdf";
import { txDb as db } from "../dbTransaction";
import { emailLogs, emailTracking } from "@shared/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { createCacheMiddleware } from "../middleware/caching";
import { currentCompanyId } from "../companyContext";
import { qbAttention } from "@shared/quickbooksFlag";
import { isQuickBooksConnected } from "../repositories/quickbooksSync";
import { visiblePurchaseOrders, generateWCSExport, loadDeliveryAddressRecord } from "./shared";
import { can, requirePermission, requireAnyPermission, canViewPurchaseOrder } from "../permissions";

export function registerPurchaseOrdersRoutes(app: Express) {
  // Purchase Order routes - optimized for performance (no server cache - role-filtered per user)
  app.get('/api/purchase-orders', isAuthenticated, createCacheMiddleware({ maxAge: 60 }), async (req: any, res) => {
    try {
      const enrichedOrders = await storage.getPurchaseOrdersEnriched();
      
      res.json(await visiblePurchaseOrders(enrichedOrders, req.user));
    } catch (error) {
      console.error("Error fetching purchase orders:", error);
      res.status(500).json({ message: "Failed to fetch purchase orders" });
    }
  });
  // Get itemized export data for purchase orders - splits each PO into individual item rows
  app.get('/api/purchase-orders/export-items', isAuthenticated, async (req: any, res) => {
    try {
      const enrichedOrders = await storage.getPurchaseOrdersEnriched();
      
      const authorizedOrders = await visiblePurchaseOrders(enrichedOrders, req.user);

      const orderIds = typeof req.query.ids === 'string' && req.query.ids
        ? req.query.ids.split(',').map((id: string) => parseInt(id)).filter((id: number) => !isNaN(id))
        : null;
      const filteredPOs = orderIds 
        ? authorizedOrders.filter((po: any) => orderIds.includes(po.id))
        : authorizedOrders;
      
      const requisitionIds = Array.from(new Set(filteredPOs.map((po: any) => po.requisitionId)));
      const itemsPromises = requisitionIds.map(id => storage.getRequisitionItems(id));
      const allItems = await Promise.all(itemsPromises);
      const itemsMap = new Map(requisitionIds.map((id, idx) => [id, allItems[idx]]));
      
      const exportData: Array<{
        poNumber: string;
        poStatus: string;
        issueDate: string;
        projectName: string;
        supplierName: string;
        requisitionNumber: string;
        itemDescription: string;
        quantity: string;
        unit: string;
        unitPrice: string;
        lineTotal: string;
        poTotal: string;
        approvedBy: string;
      }> = [];
      
      for (const po of filteredPOs) {
        const items = itemsMap.get(po.requisitionId) || [];
        
        for (const item of items) {
          exportData.push({
            poNumber: po.poNumber || '',
            poStatus: po.status || '',
            issueDate: po.issueDate || '',
            projectName: po.project?.name || '',
            supplierName: po.supplier?.name || '',
            requisitionNumber: po.requisition?.requisitionNumber || '',
            itemDescription: item.description || '',
            quantity: String(item.quantity || ''),
            unit: item.unit || '',
            unitPrice: String(item.unitPrice || ''),
            lineTotal: String(item.totalPrice || ''),
            poTotal: String(po.totalAmount || ''),
            approvedBy: po.approvedByName || ''
          });
        }
      }
      
      res.json(exportData);
    } catch (error) {
      console.error("Error fetching itemized purchase order data:", error);
      res.status(500).json({ message: "Failed to fetch itemized purchase order data" });
    }
  });
  // Get email delivery status for purchase orders - MUST be before :id route
  app.get('/api/purchase-orders/email-status', isAuthenticated, createCacheMiddleware({ maxAge: 120 }), async (req: any, res) => {
    try {
      if (!(await can(req.user, 'purchase_orders.email'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      // People who only see their own POs only get delivery status for those.
      const visibleIds = (await can(req.user, 'purchase_orders.view'))
        ? null
        : new Set((await visiblePurchaseOrders(await storage.getPurchaseOrdersEnriched(), req.user)).map((po: any) => po.id));

      const emailLogsData = await db.execute(sql`
        SELECT DISTINCT ON (entity_id)
          entity_id,
          status,
          "to",
          sent_at,
          message_id,
          error_message
        FROM email_logs
        WHERE email_type = 'purchase_order' AND entity_id IS NOT NULL AND company_id = ${currentCompanyId()}
        ORDER BY entity_id, sent_at DESC NULLS LAST
      `);

      const deliveryStatus: Record<number, {
        status: 'sent' | 'failed' | 'pending';
        lastSentAt?: Date;
        recipient?: string;
        messageId?: string;
        errorMessage?: string;
      }> = {};

      for (const log of emailLogsData.rows) {
        const row = log as any;
        if (visibleIds && !visibleIds.has(row.entity_id)) continue;
        deliveryStatus[row.entity_id] = {
          status: row.status as 'sent' | 'failed',
          lastSentAt: row.sent_at || undefined,
          recipient: row.to || undefined,
          messageId: row.message_id || undefined,
          errorMessage: row.error_message || undefined
        };
      }

      res.json(deliveryStatus);
    } catch (error) {
      console.error("Error getting purchase order email status:", error);
      res.status(500).json({ message: "Failed to load email delivery status" });
    }
  });
  app.get('/api/purchase-orders/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }
      
      // Get the purchase order
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      
      // Get the related requisition
      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (!requisition) {
        return res.status(404).json({ message: "Related requisition not found" });
      }
      
      if (!await canViewPurchaseOrder(req.user, requisition.requestedById === req.user.id)) {
        return res.status(403).json({ message: "You don't have permission to view this purchase order" });
      }
      
      // Get all related data
      const project = await storage.getProject(requisition.projectId);
      const supplier = await vendorForRequisition(requisition);
      const approver = await approverForPurchaseOrder(purchaseOrder, requisition);
      const requestedBy = await requesterForRequisition(requisition);
      const items = await storage.getRequisitionItems(requisition.id);
      
      // Get depot information if a depot was selected
      let depot = null;
      if (requisition.supplierDepotId) {
        depot = await storage.getSupplierDepot(requisition.supplierDepotId);
      }
      
      // Remove sensitive info from users
      let approverData = null;
      if (approver) {
        const { password, ...approverWithoutPassword } = approver;
        approverData = approverWithoutPassword;
      }
      
      let requesterData = null;
      if (requestedBy) {
        const { password, ...requesterWithoutPassword } = requestedBy;
        requesterData = requesterWithoutPassword;
      }
      
      // Construct the complete purchase order object with all related data
      const purchaseOrderWithDetails = {
        ...purchaseOrder,
        qbAttention: qbAttention(purchaseOrder, await isQuickBooksConnected()),
        requisition,
        project,
        supplier,
        depot,
        items,
        user: approverData,
        requestedBy: requesterData
      };
      
      res.json(purchaseOrderWithDetails);
    } catch (error) {
      console.error("Error fetching purchase order details:", error);
      res.status(500).json({ message: "Failed to fetch purchase order details" });
    }
  });
  
  // Generate PDF for purchase order
  app.get('/api/purchase-orders/:id/pdf', isAuthenticated, requireAnyPermission('purchase_orders.view', 'purchase_orders.email'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }
      
      // Get the purchase order
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      
      // Get the related requisition
      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (!requisition) {
        return res.status(404).json({ message: "Related requisition not found" });
      }
      
      if (!await canViewPurchaseOrder(req.user, requisition.requestedById === req.user.id)) {
        return res.status(403).json({ message: "You don't have permission to view this purchase order" });
      }

      // Get all related data including the user who requested it
      const project = await storage.getProject(requisition.projectId);
      const supplier = await vendorForRequisition(requisition);
      const approver = await approverForPurchaseOrder(purchaseOrder, requisition);
      const requester = await requesterForRequisition(requisition);
      const items = await storage.getRequisitionItems(requisition.id);
      
      // Get depot information if a depot was selected
      let depot = null;
      if (requisition.supplierDepotId) {
        depot = await storage.getSupplierDepot(requisition.supplierDepotId);
      }
      
      if (!project || !supplier || !approver || !requester || !items.length) {
        return res.status(400).json({ 
          message: "Missing required data to generate PDF",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasApprover: !!approver,
            hasRequester: !!requester,
            itemCount: items.length,
            hasDepot: !!depot
          }
        });
      }
      
      // Generate the PDF
      const pdfBuffer = await generatePDF('purchaseOrder', {
        purchaseOrder,
        requisition,
        deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
        items,
        project,
        supplier,
        depot,
        approver,
        user: requester
      });
      
      // Set the response headers for PDF download
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="purchase-order-${purchaseOrder.poNumber}.pdf"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      
      // Send the PDF
      res.send(pdfBuffer);
      
    } catch (error) {
      console.error("Error generating PDF:", error);
      res.status(500).json({ message: "Failed to generate PDF", error: String(error) });
    }
  });
  // Export purchase order to WCS Excel format
  app.get('/api/purchase-orders/:id/wcs-export', isAuthenticated, requirePermission('purchase_orders.export'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      // Get the purchase order
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      
      // Get the related requisition
      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (!requisition) {
        return res.status(404).json({ message: "Related requisition not found" });
      }
      
      if (!await canViewPurchaseOrder(req.user, requisition.requestedById === req.user.id)) {
        return res.status(403).json({ message: "You don't have permission to view this purchase order" });
      }

      // Get all related data
      const project = await storage.getProject(requisition.projectId);
      const supplier = await vendorForRequisition(requisition);
      const requester = await requesterForRequisition(requisition);
      const items = await storage.getRequisitionItems(requisition.id);
      
      if (!project || !supplier || !requester || !items.length) {
        return res.status(400).json({ 
          message: "Missing required data to generate WCS export",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasRequester: !!requester,
            itemCount: items.length
          }
        });
      }

      const purchaseOrderData = {
        ...purchaseOrder,
        requisition,
        project,
        supplier,
        items,
        requestedBy: requester
      };

      const excelBuffer = await generateWCSExport(purchaseOrderData);
      
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${purchaseOrder.poNumber}_WCS_Export.xlsx"`);
      res.send(excelBuffer);
    } catch (error) {
      console.error("Error generating WCS export:", error);
      res.status(500).json({ message: "Failed to generate WCS export" });
    }
  });
  // Get purchase order audit trail
  app.get('/api/purchase-orders/audit-trail/:poNumber?', isAuthenticated, async (req: any, res) => {
    try {
      // Those who can delete POs (admin, FC) can see the audit trail.
      if (!(await can(req.user, 'purchase_orders.audit_trail'))) {
        return res.status(403).json({ message: "Only admin users can view audit trails" });
      }

      const poNumber = req.params.poNumber;
      const auditTrail = await storage.getPurchaseOrderAuditTrail(poNumber);

      res.json(auditTrail);
    } catch (error) {
      console.error("Error fetching purchase order audit trail:", error);
      res.status(500).json({ message: "Failed to fetch audit trail" });
    }
  });
  // Get email tracking status for a specific purchase order
  app.get('/api/purchase-orders/:id/email-tracking', isAuthenticated, requirePermission('purchase_orders.email'), async (req: any, res) => {
    try {
      const purchaseOrderId = parseInt(req.params.id);
      if (isNaN(purchaseOrderId)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }

      // Get emails sent for this purchase order
      const emails = await db
        .select({
          id: emailLogs.id,
          to: emailLogs.to,
          cc: emailLogs.cc,
          sentAt: emailLogs.sentAt,
          trackingToken: emailLogs.trackingToken
        })
        .from(emailLogs)
        .where(and(
          eq(emailLogs.emailType, 'purchase_order'),
          eq(emailLogs.entityId, purchaseOrderId),
          eq(emailLogs.companyId, currentCompanyId())
        ))
        .orderBy(desc(emailLogs.sentAt));

      if (emails.length === 0) {
        return res.json({ hasEmails: false });
      }

      // Get tracking events for these emails (only for primary recipients - TO field)
      const emailIds = emails.map(e => e.id);
      const trackingEvents = await db
        .select()
        .from(emailTracking)
        .where(and(
          eq(emailTracking.entityType, 'purchase_order'),
          eq(emailTracking.entityId, purchaseOrderId),
          eq(emailTracking.eventType, 'opened')
        ))
        .orderBy(desc(emailTracking.timestamp));

      // Filter tracking events to only include primary recipients (TO field, not CC)
      const primaryRecipientOpens = trackingEvents.filter(event => {
        const email = emails.find(e => e.id === event.emailLogId);
        return email && event.recipientEmail === email.to; // Only track primary recipient
      });

      const latestEmail = emails[0];
      const hasBeenViewed = primaryRecipientOpens.length > 0;
      const viewedAt = hasBeenViewed ? primaryRecipientOpens[0].timestamp : null;

      res.json({
        hasEmails: true,
        latestEmailSentAt: latestEmail.sentAt,
        hasBeenViewed,
        viewedAt,
        primaryRecipient: latestEmail.to,
        viewCount: primaryRecipientOpens.length
      });

    } catch (error) {
      console.error('Error fetching purchase order email tracking:', error);
      res.status(500).json({ message: 'Failed to fetch email tracking data' });
    }
  });
}
