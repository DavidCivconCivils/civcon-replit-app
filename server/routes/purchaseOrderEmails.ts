// Emailing issued purchase orders to suppliers (single and bulk).
import { type Express } from "express";
import { escapeHtml as htmlEscape } from "../htmlEscape";
import { storage } from "../storage";
import { vendorForRequisition, requesterForRequisition, approverForPurchaseOrder } from "../pdfData";
import { isAuthenticated } from "../auth";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import { generatePDF } from "../pdf";
import { notificationService } from "../notificationService";
import ErrorLogger from "../errorLogger";
import { invalidateCache } from "../middleware/caching";
import { companyName, companyProcurementEmail, formatDate, loadDeliveryAddressRecord } from "./shared";
import { requirePermission, canViewPurchaseOrder } from "../permissions";

export function registerPurchaseOrderEmailsRoutes(app: Express) {
  
  // Email a purchase order to supplier
  app.post('/api/purchase-orders/:id/email', isAuthenticated, requirePermission('purchase_orders.email'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid purchase order ID" });
      }
      
      const purchaseOrder = await storage.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return res.status(404).json({ message: "Purchase order not found" });
      }
      if (purchaseOrder.status !== 'issued') {
        return res.status(409).json({ message: "Only issued purchase orders can be sent to the supplier. Issue it first." });
      }
      
      // Get all required data
      const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
      if (!requisition) {
        return res.status(400).json({ message: "Related requisition not found" });
      }
      if (!await canViewPurchaseOrder(req.user, requisition.requestedById === req.user.id)) {
        return res.status(403).json({ message: "You don't have permission to send this purchase order" });
      }
      
      const project = await storage.getProject(requisition.projectId);
      const supplier = await vendorForRequisition(requisition);
      const user = await approverForPurchaseOrder(purchaseOrder, requisition);
      const items = await storage.getRequisitionItems(requisition.id);
      
      // Get depot information if a depot was selected
      let depot = null;
      if (requisition.supplierDepotId) {
        depot = await storage.getSupplierDepot(requisition.supplierDepotId);
      }
      
      if (!project || !supplier || !user || !items.length) {
        return res.status(400).json({ 
          message: "Missing required data to email purchase order",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasUser: !!user,
            itemCount: items.length,
            hasDepot: !!depot
          }
        });
      }
      
      // Get the requester (person who raised the requisition)
      const requester = await requesterForRequisition(requisition);
      if (!requester) {
        return res.status(400).json({ message: "Requester not found" });
      }
      
      // Generate PDF
      const pdfBuffer = await generatePDF('purchaseOrder', {
        purchaseOrder,
        requisition,
        deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
        items,
        project,
        supplier,
        depot,
        approver: user,
        user: requester
      });
      
      // Define recipients - use depot email if depot is selected, otherwise supplier email
      const procurementEmail = await companyProcurementEmail();
      const requesterEmail = requester.email;
      const recipientEmail = depot ? depot.email : supplier.email;
      const recipientName = depot ? `${supplier.name} - ${depot.name}` : supplier.name;
      
      // CRITICAL VALIDATION: Ensure supplier/depot has an email address
      if (!recipientEmail) {
        const missingEmailEntity = depot ? `depot "${depot.name}"` : `supplier "${supplier.name}"`;
        return res.status(400).json({ 
          message: `Cannot send purchase order email: ${missingEmailEntity} has no email address on file. Please add an email address and try again.`,
          error: 'MISSING_RECIPIENT_EMAIL',
          entity: depot ? 'depot' : 'supplier',
          entityName: depot ? depot.name : supplier.name
        });
      }
      
      console.log(`QUEUE SEND: Purchase order email to: ${recipientEmail} (${depot ? 'depot' : 'supplier'}), ${procurementEmail}, ${requesterEmail}`);

      // Queue the email for background processing so the request returns immediately.
      // queueEmail stores the PDF attachment (base64) in the email_queue row and
      // re-attaches it when the background processor sends the email.
      const { emailQueueService } = await import('../emailQueue');
      console.log('Queueing PURCHASE ORDER EMAIL with data:', {
        to: recipientEmail,
        cc: [procurementEmail, requesterEmail].filter(Boolean).join(','),
        subject: `Purchase Order: ${purchaseOrder.poNumber}`,
        emailType: 'purchase_order',
        entityId: id,
        createdBy: req.user.id,
        hasAttachments: !!pdfBuffer,
        recipientType: depot ? 'depot' : 'supplier'
      });

      try {
        const queueId = await emailQueueService.queueEmail({
          to: recipientEmail,
          cc: [procurementEmail, requesterEmail].filter(Boolean).join(','),
          subject: `Purchase Order: ${purchaseOrder.poNumber}`,
          text: `A purchase order (${purchaseOrder.poNumber}) has been issued for ${project.name}. Please see attached PDF for details.`,
          html: `
            <h1>Purchase Order: ${htmlEscape(String(purchaseOrder.poNumber))}</h1>
            <p>Dear ${htmlEscape(String(recipientName))},</p>
            <p>We are pleased to issue the attached purchase order for the following:</p>
            <ul>
              <li><strong>Purchase Order Number:</strong> ${htmlEscape(String(purchaseOrder.poNumber))}</li>
              <li><strong>Project:</strong> ${htmlEscape(String(project.name))} (${htmlEscape(String(project.contractNumber || 'No contract number'))})</li>
              <li><strong>Total Amount:</strong> £${htmlEscape(String(purchaseOrder.totalAmount))}</li>
              ${depot ? `<li><strong>Depot:</strong> ${htmlEscape(depot.name)}</li>` : ''}
            </ul>
            <p>Please download the attached PDF to view complete purchase order details: <strong>${htmlEscape(String(purchaseOrder.poNumber))}.pdf</strong></p>
            <p>For any questions, please contact us at ${htmlEscape(String(procurementEmail))}.</p>
            <p>Regards,<br>${htmlEscape(await companyName())}</p>
          `,
          attachments: [
            {
              filename: `${purchaseOrder.poNumber}.pdf`,
              content: pdfBuffer
            }
          ],
          emailType: 'purchase_order',
          entityId: id,
          createdBy: req.user.id
        });

        console.log(`✅ PURCHASE ORDER EMAIL QUEUED - PO: ${purchaseOrder.poNumber}, Queue ID: ${queueId}, To: ${recipientEmail}`);
        invalidateCache('/api/purchase-orders/email-status');
        res.json({
          message: "Purchase order email queued for sending",
          recipients: [recipientEmail, procurementEmail, requesterEmail].filter(Boolean),
          recipientType: depot ? 'depot' : 'supplier',
          recipientName: recipientName,
          recipientEmail: recipientEmail,
          queued: true,
          success: true
        });
      } catch (queueError) {
        // queueEmail only throws on validation/DB-insert failure (rare).
        console.error(`❌ PURCHASE ORDER EMAIL QUEUE FAILED - PO: ${purchaseOrder.poNumber}, Error:`, queueError);
        await ErrorLogger.logError(
          queueError instanceof Error ? queueError : new Error(`Failed to queue purchase order email: ${String(queueError)}`),
          req.user.id,
          req.user.email,
          req.originalUrl,
          {
            endpoint: '/api/purchase-orders/:id/email',
            method: 'POST',
            requestBody: {
              poNumber: purchaseOrder.poNumber,
              recipientEmail,
              recipientType: depot ? 'depot' : 'supplier',
              error: queueError instanceof Error ? queueError.message : String(queueError)
            }
          }
        );

        res.status(500).json({
          message: "Failed to queue purchase order email. Please try again or contact support.",
          error: queueError instanceof Error ? queueError.message : String(queueError),
          poNumber: purchaseOrder.poNumber,
          success: false
        });
      }
    } catch (error) {
      console.error("Error emailing purchase order:", error);
      console.error("Error details:", error instanceof Error ? error.message : String(error));
      console.error("Error stack:", error instanceof Error ? error.stack : undefined);
      res.status(500).json({
        message: "Failed to email purchase order",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });
  // Bulk email multiple purchase orders
  const MAX_BULK_EMAIL_ORDERS = 50;
  app.post('/api/purchase-orders/bulk-email', isAuthenticated, requirePermission('purchase_orders.email'), async (req: any, res) => {
    try {
      const parsedIds = z.array(z.coerce.number().int().positive()).min(1, "No order IDs provided")
        .max(MAX_BULK_EMAIL_ORDERS, `You can email at most ${MAX_BULK_EMAIL_ORDERS} purchase orders at once`)
        .safeParse(req.body?.orderIds);
      if (!parsedIds.success) {
        return res.status(400).json({ message: fromZodError(parsedIds.error).message });
      }
      const processedOrderIds = Array.from(new Set(parsedIds.data));

      let queued = 0;
      let failed = 0;
      const results = [];
      
      for (const orderId of processedOrderIds) {
        try {
          const id = orderId;
          const purchaseOrder = await storage.getPurchaseOrder(id);
          if (!purchaseOrder) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Purchase order not found' });
            continue;
          }
          if (purchaseOrder.status !== 'issued') {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Only issued purchase orders can be sent' });
            continue;
          }
          
          // Get all required data
          const requisition = await storage.getRequisition(purchaseOrder.requisitionId);
          if (!requisition) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Related requisition not found' });
            continue;
          }
          if (!await canViewPurchaseOrder(req.user, requisition.requestedById === req.user.id)) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Not permitted' });
            continue;
          }
          
          const project = await storage.getProject(requisition.projectId);
          const supplier = await vendorForRequisition(requisition);
          const user = await approverForPurchaseOrder(purchaseOrder, requisition);
          const items = await storage.getRequisitionItems(requisition.id);
          
          // Get depot information if a depot was selected
          let depot = null;
          if (requisition.supplierDepotId) {
            depot = await storage.getSupplierDepot(requisition.supplierDepotId);
          }
          
          if (!project || !supplier || !user || !items.length) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Missing required data' });
            continue;
          }
          
          // Get the requester
          const requester = await requesterForRequisition(requisition);
          if (!requester) {
            failed++;
            results.push({ orderId, status: 'failed', error: 'Requester not found' });
            continue;
          }
          
          // Generate PDF for this purchase order
          const pdfBuffer = await generatePDF('purchaseOrder', {
            purchaseOrder,
            requisition,
            deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
            items,
            project,
            supplier,
            depot,
            approver: user,
            user: requester
          });
          
          // Define recipients - use depot email if depot is selected, otherwise supplier email
          const procurementEmail = await companyProcurementEmail();
          const requesterEmail = requester.email;
          const recipientEmail = depot ? depot.email : supplier.email;
          const recipientName = depot ? `${supplier.name} - ${depot.name}` : supplier.name;
          
          // CRITICAL VALIDATION: Ensure supplier/depot has an email address
          if (!recipientEmail) {
            const missingEmailEntity = depot ? `depot "${depot.name}"` : `supplier "${supplier.name}"`;
            failed++;
            results.push({ 
              orderId, 
              status: 'failed', 
              error: `${missingEmailEntity} has no email address on file`,
              poNumber: purchaseOrder.poNumber
            });
            console.error(`❌ Cannot email PO ${purchaseOrder.poNumber}: ${missingEmailEntity} has no email address`);
            continue;
          }
          
          console.log(`Queueing email for PO ${purchaseOrder.poNumber} to: ${recipientEmail} (${depot ? 'depot' : 'supplier'}), ${procurementEmail}, ${requesterEmail}`);
          
          // Queue email for background processing - faster bulk operations
          console.log(`Bulk email - BACKGROUND QUEUE for order ID ${orderId}`);
          const { emailQueueService } = await import('../emailQueue');
          const queueId = await emailQueueService.queueEmail({
            to: recipientEmail,
            cc: [procurementEmail, requesterEmail].filter(Boolean).join(','),
            subject: `Purchase Order: ${purchaseOrder.poNumber}`,
            text: `A purchase order (${purchaseOrder.poNumber}) has been issued for ${project.name}. Please see attached PDF for details.`,
            html: `
              <h1>Purchase Order: ${htmlEscape(String(purchaseOrder.poNumber))}</h1>
              <p>Dear ${htmlEscape(String(recipientName))},</p>
              <p>We are pleased to issue the attached purchase order for the following:</p>
              <ul>
                <li><strong>Purchase Order Number:</strong> ${htmlEscape(String(purchaseOrder.poNumber))}</li>
                <li><strong>Project:</strong> ${htmlEscape(String(project.name))} (${htmlEscape(String(project.contractNumber || 'No contract number'))})</li>
                <li><strong>Issue Date:</strong> ${htmlEscape(String(formatDate(new Date(purchaseOrder.issueDate ?? Date.now()))))}</li>
                <li><strong>Total Amount:</strong> £${htmlEscape(String(purchaseOrder.totalAmount))}</li>
                ${depot ? `<li><strong>Depot:</strong> ${htmlEscape(depot.name)}</li>` : ''}
              </ul>
              <p>Please review the attached purchase order for complete details.</p>
              <p>For any questions, please contact us at ${htmlEscape(String(procurementEmail))}.</p>
              <p>Regards,<br>${htmlEscape(await companyName())}</p>
            `,
            attachments: [
              {
                filename: `${purchaseOrder.poNumber}.pdf`,
                content: pdfBuffer
              }
            ],
            emailType: 'purchase_order',
            entityId: id,
            createdBy: req.user.id
          });
          
          console.log(`Bulk email - QUEUE SUCCESS for order ID ${orderId} to ${recipientEmail} (${depot ? 'depot' : 'supplier'}) - Queue ID: ${queueId}`);
          queued++;
          results.push({ 
            orderId, 
            status: 'queued', 
            queueId: queueId,
            recipientType: depot ? 'depot' : 'supplier',
            recipientEmail: recipientEmail
          });
          
        } catch (error) {
          console.error(`Error processing order ${orderId}:`, error);
          failed++;
          results.push({ orderId, status: 'failed', error: String(error) });
        }
      }
      
      console.log(`Bulk email processing complete: ${queued} queued for background sending, ${failed} failed`);
      
      // Create summary notification for bulk email operation
      if (queued > 0 || failed > 0) {
        try {
          const userId = req.user.id;
          let notificationMessage = '';
          let notificationType = 'info';
          
          if (failed === 0) {
            notificationMessage = `Successfully queued ${queued} purchase order emails for background sending`;
            notificationType = 'success';
          } else if (queued === 0) {
            notificationMessage = `Failed to queue ${failed} purchase order emails`;
            notificationType = 'error';
          } else {
            notificationMessage = `Queued ${queued} emails for background sending, ${failed} failed`;
            notificationType = 'warning';
          }
          
          await notificationService.notifyBulkEmailProcessed(
            userId,
            queued,
            failed,
            processedOrderIds.length
          );
        } catch (error) {
          console.error('Failed to create bulk email notification:', error);
        }
      }
      
      res.json({
        message: `Bulk email processing complete - emails queued for background sending`,
        sent: queued,
        failed,
        total: processedOrderIds.length,
        results
      });
      
    } catch (error) {
      console.error("Error in bulk email:", error);
      res.status(500).json({ message: "Failed to process bulk email" });
    }
  });
}
