// Requisitions: list, detail, PDF, email, create, edit, works type.
import { type Express, type Response } from "express";
import { escapeHtml as htmlEscape } from "../htmlEscape";
import { storage, NotInCompanyError } from "../storage";
import { vendorForRequisition, requesterForRequisition } from "../pdfData";
import { isAuthenticated } from "../auth";
import { requisitionRequestSchema, sumItemTotals, isProjectClosedForOrdering, type InsertRequisition } from "@shared/schema";
import { ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { notificationService } from "../notificationService";
import { inTransaction } from "../dbTransaction";
import { createCacheMiddleware, invalidateCache } from "../middleware/caching";
import { deliveryDisplay } from "@shared/delivery";
import { companyName, companyProcurementEmail, formatDate, loadDeliveryAddressRecord } from "./shared";
import { can, requirePermission, requireAnyPermission, canViewRequisition } from "../permissions";
import { hasFullAccess } from "@shared/permissions";
import { qbVendorChoiceSchema, withoutCoding } from "../quickbooksCoding";
import { applyQbVendorChoice } from "../repositories/quickbooksSync";
import { canCodeForQuickBooks } from "../quickbooksEditAccess";
import { getCurrentCompany } from "../companies";

export function registerRequisitionsRoutes(app: Express) {
  // Requisition routes
  app.get('/api/requisitions', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), createCacheMiddleware({
    maxAge: 60,
    // Role-scoped responses — key must include user id + role so non-admin users
    // don't share cache entries with each other or with admins.
    key: (req: any) => `requisitions:${req.user?.id}:${req.user?.role}:${req.originalUrl}`,
  }), async (req: any, res) => {
    try {
      // Extract pagination and filter parameters
      const page = parseInt(req.query.page as string) || 1;
      const pageSize = parseInt(req.query.pageSize as string) || 50;
      const status = req.query.status as string | undefined;
      const projectId = req.query.projectId ? parseInt(req.query.projectId as string) || undefined : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 100) : undefined;
      const worksType = ['normal_works', 'ce', 'untagged'].includes(req.query.worksType as string) ? req.query.worksType as string : undefined;

      // Determine userId filter based on role
      let userId: string | undefined;
      if (!(await can(req.user, 'requisitions.view_all'))) {
        // Regular users only see their own requisitions
        userId = req.user.id;
      }

      // Get paginated requisitions with counts
      const result = await storage.getRequisitionsPaginated({
        page,
        pageSize,
        status,
        projectId,
        search,
        userId,
        worksType
      });
      
      res.json(result);
    } catch (error) {
      console.error("Error fetching requisitions:", error);
      res.status(500).json({ message: "Failed to fetch requisitions" });
    }
  });
  
  // Get requisition by ID with all related data
  app.get('/api/requisitions/:id(\\d+)', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      // Get the requisition
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      
      // Check user permission (admin/finance/operations/contracts_manager/financial_controller see all, others only see their own)
      if (!await canViewRequisition(req.user, requisition.requestedById === req.user.id)) {
        return res.status(403).json({ message: "You don't have permission to view this requisition" });
      }

      // Get related data
      const project = await storage.getProject(requisition.projectId);
      const supplier = await vendorForRequisition(requisition);
      const requestedBy = await requesterForRequisition(requisition);
      const items = await storage.getRequisitionItems(requisition.id);
      
      // Remove sensitive info from user
      const { password, ...userWithoutPassword } = requestedBy || {};
      
      // Construct the complete requisition object with all related data
      const requisitionWithDetails = {
        ...requisition,
        project,
        supplier,
        user: userWithoutPassword,
        items
      };
      
      res.json(requisitionWithDetails);
    } catch (error) {
      console.error("Error fetching requisition details:", error);
      res.status(500).json({ message: "Failed to fetch requisition details" });
    }
  });
  app.get('/api/requisitions/:id/items', isAuthenticated, requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }

      // Get the requisition first to check permissions
      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }

      // Check user permission (admin/finance/operations/contracts_manager/financial_controller see all, others only see their own)
      if (!await canViewRequisition(req.user, requisition.requestedById === req.user.id)) {
        return res.status(403).json({ message: "You don't have permission to view this requisition" });
      }

      // Get requisition items
      const items = await storage.getRequisitionItems(id);
      res.json(items);
    } catch (error) {
      console.error("Error fetching requisition items:", error);
      res.status(500).json({ message: "Failed to fetch requisition items" });
    }
  });
  app.post('/api/requisitions', isAuthenticated, requirePermission('requisitions.create'), async (req: any, res) => {
    try {
      // Get user ID properly (session-based auth doesn't have claims.sub)
      const userId = req.user.id;
      
      // Status, approvals, requester and total are set here, never taken from the client.
      const { items, ...requestData } = requisitionRequestSchema.parse(req.body);
      const requisitionData: InsertRequisition = {
        ...requestData,
        status: 'pending',
        requestedById: userId,
        totalAmount: sumItemTotals(items),
      };

      // Block requisition creation against a completed project
      const targetProject = await storage.getProject(requisitionData.projectId);
      if (!targetProject) {
        return res.status(404).json({ message: "Project not found" });
      }
      if (isProjectClosedForOrdering(targetProject.status)) {
        return res.status(400).json({
          message: `Cannot raise a requisition: project "${targetProject.name}" is completed.`
        });
      }

      // Block requisition creation if subcontractor has expired compliance items
      if (requisitionData.subcontractorId) {
        const compliance = await storage.getSubcontractorComplianceStatus(requisitionData.subcontractorId);
        if (!compliance.compliant) {
          return res.status(400).json({
            message: "Cannot create requisition: subcontractor has expired compliance items",
            issues: compliance.issues
          });
        }
      }

      // Create the requisition
      const skipContractsApproval = !!(await getCurrentCompany())?.skipContractsApproval;
      const { duplicate, ...requisition } = await storage.createRequisition(requisitionData, items, { skipContractsApproval });
      // An accidental double submit: hand back the original, with no second email or log.
      if (duplicate) return res.status(200).json(requisition);

      // Log the requisition creation to system logs
      try {
        const project = await storage.getProject(requisition.projectId);
        const supplier = await vendorForRequisition(requisition);
        const subcontractor = requisition.subcontractorId ? await storage.getSubcontractor(requisition.subcontractorId) : null;
        await storage.createSystemLog({
          userId: userId,
          userName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
          userEmail: req.user.email,
          action: 'requisition_created',
          entityType: 'requisition',
          entityId: requisition.id,
          entityNumber: requisition.requisitionNumber,
          details: {
            projectName: project?.name,
            supplierName: supplier?.name || subcontractor?.name,
            totalAmount: requisition.totalAmount,
            itemCount: items.length,
            ...(skipContractsApproval && { contractsApprovalSkipped: true }),
          },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined
        });
      } catch (logError) {
        console.error("Error logging requisition creation:", logError);
      }
      
      // Note: Removed automatic change tracking for business operations
      
      // Tell the next approvers there is a requisition waiting for them.
      try {
        const requesterName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email;
        await notificationService.notifyRequisitionApproval(
          requisition.id,
          requisition.requisitionNumber,
          requesterName,
          parseFloat(requisition.totalAmount).toFixed(2),
          skipContractsApproval ? 'financial_controller' : 'contracts_manager'
        );
      } catch (emailError) {
        console.error('Error sending contracts manager notification:', emailError);
      }

      // If email flag is set, also send email to procurement and CC the creator (legacy behavior)
      if (req.body?.emailToFinance === true) {
        try {
          const project = await storage.getProject(requisition.projectId);
          const supplier = await vendorForRequisition(requisition);
          const requester = await storage.getUser(userId);
          const items = await storage.getRequisitionItems(requisition.id);

          if (project && supplier && requester && items.length > 0) {
            // Import required functions
            const { emailQueueService } = await import('../emailQueue');
            const { generatePDF } = await import('../pdf');
            
            // Generate PDF for attachment
            const pdfBuffer = await generatePDF('requisition', {
              requisition,
              deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
              items,
              project,
              supplier,
              user: requester
            });
            
            // Send email to procurement and CC requester immediately
            const procurementEmail = await companyProcurementEmail();
            const requesterEmail = requester.email;

            console.log(`Sending requisition creation email immediately to: ${procurementEmail}, CC: ${requesterEmail}`);
            
            const emailResult = await emailQueueService.sendEmailImmediately({
              to: procurementEmail,
              cc: requesterEmail,
              subject: `New Purchase Requisition: ${requisition.requisitionNumber}`,
              text: `A new purchase requisition (${requisition.requisitionNumber}) has been submitted by ${requester.firstName || ''} ${requester.lastName || ''} for project ${project.name}. Please review for procurement processing.`,
              html: `
                <h1>New Purchase Requisition</h1>
                <p>A new purchase requisition has been submitted with the following details:</p>
                <ul>
                  <li><strong>Requisition Number:</strong> ${htmlEscape(requisition.requisitionNumber)}</li>
                  <li><strong>Project:</strong> ${htmlEscape(project.name)} (${htmlEscape(project.contractNumber || 'No contract number')})</li>
                  <li><strong>${htmlEscape(String(requisition.subcontractorId ? 'Subcontractor' : 'Supplier'))}:</strong> ${htmlEscape(supplier.name)}</li>
                  <li><strong>Requested By:</strong> ${htmlEscape(`${requester.firstName || ''} ${requester.lastName || ''}`.trim())} (${htmlEscape(requester.email)})</li>
                  <li><strong>Amount:</strong> £${htmlEscape(requisition.totalAmount)}</li>
                  <li><strong>Delivery Method:</strong> ${htmlEscape(deliveryDisplay(requisition.deliveryMethod).methodLabel)}</li>
                  <li><strong>${htmlEscape(deliveryDisplay(requisition.deliveryMethod).dateLabel)}:</strong> ${htmlEscape(formatDate(requisition.deliveryDate))}</li>
                </ul>
                <p>Please review this requisition for procurement processing.</p>
                <p>For any questions, please contact ${htmlEscape(await companyName())}.</p>
              `,
              attachments: [
                {
                  filename: `${requisition.requisitionNumber}.pdf`,
                  content: pdfBuffer
                }
              ],
              emailType: 'requisition_creation',
              entityId: requisition.id,
              createdBy: userId
            });

            if (emailResult.success) {
              console.log(`Requisition creation email sent immediately - Message ID: ${emailResult.messageId}`);
            } else {
              console.error('Failed to send requisition creation email:', emailResult.error);
            }
          }
        } catch (emailError) {
          console.error('Error sending requisition email:', emailError);
          // Don't fail the requisition creation if email fails
        }
      }
      
      // Invalidate caches and return response
      invalidateCache('/api/requisitions');
      invalidateCache('/api/dashboard');
      res.status(201).json(requisition);
    } catch (error) {
      if (error instanceof ZodError) {
        console.error("Validation error creating requisition:", fromZodError(error).message);
        return res.status(400).json({ message: fromZodError(error).message });
      }
      if (error instanceof NotInCompanyError) {
        return res.status(400).json({ message: error.message });
      }
      console.error("Error creating requisition:", error);
      res.status(500).json({ message: "Failed to create requisition" });
    }
  });
  // Update requisition (full update for finance/admin)
  app.put('/api/requisitions/:id(\\d+)', isAuthenticated, async (req: any, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }

      // Check if user has permission to edit requisitions (operations has view-only access)
      const userRole = req.user.role;
      if (!hasFullAccess(userRole) && userRole !== 'finance') {
        return res.status(403).json({ message: "Insufficient permissions to edit requisitions" });
      }

      // Workflow fields (status, approvals, requester) can't be edited here.
      const { items: submittedItems, ...requisitionData } = requisitionRequestSchema.parse(req.body);
      const qbVendor = qbVendorChoiceSchema.parse(req.body.qbVendor);
      const canCode = await canCodeForQuickBooks(req.user);
      const items = canCode ? submittedItems : submittedItems.map(withoutCoding);

      const existingRequisition = await storage.getRequisition(id);
      if (!existingRequisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }

      // Once the PO has gone to the supplier the requisition is a historical record.
      const existingPo = await storage.getPurchaseOrderByRequisition(id);
      if (existingPo && existingPo.status === 'issued') {
        return res.status(409).json({ message: "This requisition's purchase order has already been issued, so it can no longer be edited" });
      }

      const totalAmount = sumItemTotals(items);
      const updatedRequisition = await inTransaction(async () => {
        const updated = await storage.updateRequisition(id, { ...requisitionData, totalAmount });
        await storage.replaceRequisitionItems(id, items);
        if (canCode && updated) await applyQbVendorChoice(id, updated.supplierId, qbVendor);
        // Keep a pending PO's amount in step with the requisition it was raised from.
        if (existingPo && existingPo.status === 'pending') {
          await storage.updatePurchaseOrder(existingPo.id, { totalAmount });
        }
        return updated;
      });
      if (!updatedRequisition) {
        return res.status(404).json({ message: "Failed to update requisition" });
      }

      // Invalidate caches and return updated requisition
      invalidateCache('/api/requisitions');
      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/dashboard');
      if (qbVendor?.linkSupplier) invalidateCache('/api/suppliers');
      res.json(updatedRequisition);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating requisition:", error);
      res.status(500).json({ message: "Failed to update requisition" });
    }
  });
  app.patch('/api/requisitions/:id/works-type', isAuthenticated, async (req: any, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      const userRole = req.user.role;
      if (!(await can(req.user, 'requisitions.tag_works_type'))) {
        return res.status(403).json({ message: "Insufficient permissions" });
      }
      const { worksType } = req.body;
      if (worksType !== null && worksType !== 'normal_works' && worksType !== 'ce') {
        return res.status(400).json({ message: "Invalid worksType value" });
      }
      const updated = await storage.updateRequisition(id, { worksType });
      if (!updated) {
        return res.status(404).json({ message: "Requisition not found" });
      }
      invalidateCache('/api/requisitions');
      invalidateCache('/api/purchase-orders');
      invalidateCache('/api/dashboard');
      res.json(updated);
    } catch (error) {
      console.error("Error updating works type:", error);
      res.status(500).json({ message: "Failed to update works type" });
    }
  });
}
