// Requisition PDF download and emailing.
import { type Express } from "express";
import { escapeHtml as htmlEscape } from "../htmlEscape";
import { storage } from "../storage";
import { vendorForRequisition, requesterForRequisition } from "../pdfData";
import { isAuthenticated } from "../auth";
import { generatePDF } from "../pdf";
import { companyName, companyProcurementEmail, loadDeliveryAddressRecord } from "./shared";
import { requireAnyPermission, canViewRequisition } from "../permissions";

export function registerRequisitionDocumentsRoutes(app: Express) {
  
  // PDF Generation endpoint
  app.get('/api/requisitions/:id/pdf', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      // Get all required data
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      if (!await canViewRequisition(req.user, requisition.requestedById === req.user.id)) {
        return res.status(403).json({ message: "You don't have permission to view this requisition" });
      }
      
      const project = await storage.getProject(requisition.projectId);
      const supplier = await vendorForRequisition(requisition);
      const user = await requesterForRequisition(requisition);
      const items = await storage.getRequisitionItems(requisition.id);
      
      if (!project || !supplier || !user || !items.length) {
        return res.status(400).json({ 
          message: "Missing required data to generate PDF",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasUser: !!user,
            itemCount: items.length
          }
        });
      }
      
      // Generate the PDF
      const pdfBuffer = await generatePDF('requisition', {
        requisition,
        deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
        items,
        project,
        supplier,
        user
      });
      
      // Set the response headers for PDF download
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="requisition-${requisition.requisitionNumber}.pdf"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      
      // Send the PDF
      res.send(pdfBuffer);
      
    } catch (error) {
      console.error("Error generating PDF:", error);
      res.status(500).json({ message: "Failed to generate PDF", error: String(error) });
    }
  });
  // Email a requisition to finance
  app.post('/api/requisitions/:id/email', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      // Get all required data
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      if (!await canViewRequisition(req.user, requisition.requestedById === req.user.id)) {
        return res.status(403).json({ message: "You don't have permission to view this requisition" });
      }
      
      const project = await storage.getProject(requisition.projectId);
      const supplier = await vendorForRequisition(requisition);
      const user = await requesterForRequisition(requisition);
      const items = await storage.getRequisitionItems(requisition.id);
      
      if (!project || !supplier || !user) {
        console.error(`Missing data for requisition ${id}:`, {
          requisition: {
            id: requisition.id,
            projectId: requisition.projectId,
            supplierId: requisition.supplierId,
            requestedById: requisition.requestedById
          },
          hasProject: !!project,
          hasSupplier: !!supplier,
          hasUser: !!user,
          itemCount: items?.length || 0
        });
        
        return res.status(400).json({ 
          message: "Missing required data to email requisition",
          details: {
            hasProject: !!project,
            hasSupplier: !!supplier,
            hasUser: !!user,
            itemCount: items?.length || 0,
            projectId: requisition.projectId,
            supplierId: requisition.supplierId,
            requestedById: requisition.requestedById
          }
        });
      }

      // Handle case where items might be empty (allow emails for requisitions without items)
      if (!items || items.length === 0) {
        console.log(`Warning: Requisition ${requisition.requisitionNumber} has no items, but proceeding with email`);
      }
      
      // Generate PDF
      const pdfBuffer = await generatePDF('requisition', {
        requisition,
        deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
        items,
        project,
        supplier,
        user
      });
      
      // Send email to procurement and CC requester
      const procurementEmail = await companyProcurementEmail();
      const requesterEmail = user.email;
      
      console.log(`BACKGROUND QUEUE: Requisition email to: ${procurementEmail}, CC: ${requesterEmail}`);
      
      // Queue email for background processing - frontend responds immediately
      const { emailQueueService } = await import('../emailQueue');
      const queueId = await emailQueueService.queueEmail({
        to: procurementEmail,
        cc: requesterEmail,
        subject: `New Purchase Requisition: ${requisition.requisitionNumber}`,
        text: `A new purchase requisition (${requisition.requisitionNumber}) has been submitted by ${user.firstName || ''} ${user.lastName || ''} for project ${project.name}. Please review for procurement processing.`,
        html: `
          <h1>New Purchase Requisition</h1>
          <p>A new purchase requisition has been submitted with the following details:</p>
          <ul>
            <li><strong>Requisition Number:</strong> ${htmlEscape(String(requisition.requisitionNumber))}</li>
            <li><strong>Project:</strong> ${htmlEscape(String(project.name))} (${htmlEscape(String(project.contractNumber || 'No contract number'))})</li>
            <li><strong>Supplier:</strong> ${htmlEscape(String(supplier.name))}</li>
            <li><strong>Requested By:</strong> ${htmlEscape(String(user.firstName || ''))} ${htmlEscape(String(user.lastName || ''))} (${htmlEscape(String(user.email))})</li>
            <li><strong>Amount:</strong> £${htmlEscape(String(requisition.totalAmount))}</li>
          </ul>
          <p>Please download the attached PDF for complete requisition details: <strong>${htmlEscape(String(requisition.requisitionNumber))}.pdf</strong></p>
          <p>Please review this requisition for procurement processing.</p>
          <p>For any questions, please contact ${htmlEscape(await companyName())}.</p>
        `,
        attachments: [
          {
            filename: `${requisition.requisitionNumber}.pdf`,
            content: pdfBuffer
          }
        ],
        emailType: 'requisition',
        entityId: requisition.id,
        createdBy: req.user.id
      });
      
      console.log(`BACKGROUND QUEUE SUCCESS - Queue ID: ${queueId}`);
      res.json({ 
        success: true, 
        message: "Requisition email queued successfully and will be sent in the background",
        recipients: [procurementEmail, requesterEmail].filter(Boolean),
        queueId: queueId
      });
    } catch (error) {
      console.error("Error sending requisition email:", error);
      res.status(500).json({ success: false, message: "Failed to send email", error: String(error) });
    }
  });
}
