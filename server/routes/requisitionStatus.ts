// The requisition approval workflow (status changes and their emails).
import { type Express, type Response } from "express";
import { escapeHtml as htmlEscape } from "../htmlEscape";
import { storage } from "../storage";
import { vendorForRequisition, requesterForRequisition } from "../pdfData";
import { canCancelRequisition, isOpenRequisitionStatus, requisitionAlreadyMovedOn } from "@shared/permissions";
import { can } from "../permissions";
import { isAuthenticated } from "../auth";
import { type InsertRequisition } from "@shared/schema";
import { inTransaction, advisoryLock } from "../dbTransaction";
import ErrorLogger from "../errorLogger";
import { invalidateCache } from "../middleware/caching";
import { companyName, companyProcurementEmail, loadDeliveryAddressRecord } from "./shared";
import { logStatusChange } from "./requisitionStatusLog";
import { saveItemCoding } from "../repositories/quickbooksSync";
import { itemCodingSchema } from "../quickbooksCoding";
import { qbBlockResponse } from "../quickbooksReadiness";

export function registerRequisitionStatusRoutes(app: Express) {
  app.put('/api/requisitions/:id/status', isAuthenticated, async (req: any, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid requisition ID" });
      }
      
      const status = req.body?.status;
      const rejectionReason = typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : '';
      const financialControllerNote = typeof req.body?.financialControllerNote === 'string' ? req.body.financialControllerNote.trim() : '';
      if (!['contracts_approved', 'financial_controller_approved', 'approved', 'rejected', 'cancelled'].includes(status)) {
        return res.status(400).json({ message: "Invalid status value" });
      }

      // Optional per-line QuickBooks coding, only meaningful at the FC step.
      const parsedCoding = itemCodingSchema.safeParse(req.body?.itemCoding ?? []);
      if (!parsedCoding.success) {
        return res.status(400).json({ message: "Invalid QuickBooks coding" });
      }
      const itemCoding = status === 'financial_controller_approved' ? parsedCoding.data : [];
      if (status === 'rejected' && !rejectionReason) {
        return res.status(400).json({ message: "Rejection reason is required" });
      }

      const requisition = await storage.getRequisition(id);
      if (!requisition) {
        return res.status(404).json({ message: "Requisition not found" });
      }

      const role = req.user.role;
      // Each workflow step is its own permission (Administrator always holds all of them).
      const [canApproveContracts, canApproveFinancial, canRaisePo] = await Promise.all([
        can(req.user, 'requisitions.approve_contracts'),
        can(req.user, 'requisitions.approve_financial'),
        can(req.user, 'requisitions.raise_po'),
      ]);
      const isRequester = requisition.requestedById === req.user.id;
      const currentStatus = (requisition.status ?? '').toLowerCase();

      // Each stage may only be performed by a role holding its permission, from the stage
      // before it. People may approve their own requisitions and more than one stage (the
      // owner's choice: small teams often have one person covering several roles).
      let hasPermission = false;
      if (status === 'contracts_approved') {
        hasPermission = canApproveContracts && currentStatus === 'pending';
      } else if (status === 'financial_controller_approved') {
        hasPermission = canApproveFinancial && currentStatus === 'contracts_approved';
      } else if (status === 'approved') {
        hasPermission = canRaisePo && currentStatus === 'financial_controller_approved';
      } else if (status === 'rejected') {
        hasPermission = (canApproveContracts || canApproveFinancial || canRaisePo) && isOpenRequisitionStatus(currentStatus);
      } else if (status === 'cancelled') {
        hasPermission = canCancelRequisition(role, isRequester, currentStatus);
      }

      if (!hasPermission) {
        // Holding the step's permission but being at the wrong status means someone else
        // already moved the requisition on — say so instead of a misleading "no permission".
        const holdsStepPermission =
          (status === 'contracts_approved' && canApproveContracts) ||
          (status === 'financial_controller_approved' && canApproveFinancial) ||
          (status === 'approved' && canRaisePo) ||
          (status === 'rejected' && (canApproveContracts || canApproveFinancial || canRaisePo));
        const movedOn = holdsStepPermission ? requisitionAlreadyMovedOn(status, currentStatus) : null;
        if (movedOn) {
          invalidateCache('/api/requisitions');
          return res.status(409).json({ message: movedOn });
        }
        return res.status(403).json({ message: "You don't have permission to update this requisition to that status" });
      }

      // QuickBooks would reject this order, so don't let it through the FC step.
      if (status === 'financial_controller_approved') {
        const notReady = await qbBlockResponse(requisition, itemCoding.map((c) => ({ itemId: c.itemId, qbItemId: c.qbItemId, qbAccountId: c.qbAccountId })));
        if (notReady) return res.status(400).json(notReady);
      }

      const approverName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email;
      const updateData: Partial<InsertRequisition> = { status };
      if (status === 'rejected') {
        updateData.rejectionReason = rejectionReason;
      }
      if (status === 'contracts_approved') {
        updateData.contractsApprovedById = req.user.id;
        updateData.contractsApprovedAt = new Date();
        updateData.contractsApprovedByName = approverName;
      }
      if (status === 'financial_controller_approved') {
        updateData.financialControllerApprovedById = req.user.id;
        updateData.financialControllerApprovedAt = new Date();
        updateData.financialControllerNote = financialControllerNote || null;
        updateData.financialControllerApprovedByName = approverName;
      }

      // The status change and its PO side effects happen together or not at all, and
      // only if nobody else moved the requisition on in the meantime.
      // FC approval does not create a Purchase Order: Finance raises it manually from the
      // "Create Purchase Order" form, entering the real PO number, after FC approval.
      const outcome = await inTransaction(async () => {
        await advisoryLock(`requisition:${id}`);
        const updated = await storage.transitionRequisitionStatus(id, [currentStatus], updateData);
        if (!updated) return null;
        await saveItemCoding(id, itemCoding);

        let cancelledPo: any = null;
        // Rejecting/cancelling while a Pending PO exists cancels that PO, so no orphan
        // remains in the Finance queue.
        if (status === 'rejected' || status === 'cancelled') {
          const existingPO = await storage.getPurchaseOrderByRequisition(id);
          if (existingPO?.status === 'pending') {
            cancelledPo = await storage.updatePurchaseOrder(existingPO.id, { status: 'cancelled' });
          }
        }
        return { updated, cancelledPo };
      });

      if (!outcome) {
        return res.status(409).json({ message: "This requisition was updated by someone else. Refresh and try again." });
      }
      const updatedRequisition = outcome.updated;

      if (outcome.cancelledPo) invalidateCache('/api/purchase-orders');
      await logStatusChange(req, {
        requisition, status, rejectionReason, financialControllerNote,
        cancelledPo: outcome.cancelledPo,
      });

      // Final approval never creates a PO — Finance raises it manually. This legacy
      // branch is retained only for its requester notification email.
      if (status === 'approved') {
        const userId = req.user.id;
        const user = await storage.getUser(userId);

        // Only mention a PO in the notification if Finance has already raised one.
        const purchaseOrder: any = await storage.getPurchaseOrderByRequisition(id);

        // Send approval notification — all prep + send steps are best-effort
        try {
          const project = await storage.getProject(requisition.projectId);
          const supplier = await vendorForRequisition(requisition);
          const requester = await requesterForRequisition(requisition);

          if (requisition.supplierDepotId) {
            await storage.getSupplierDepot(requisition.supplierDepotId);
          }

          if (project && supplier && requester?.email && user && purchaseOrder) {
            const { emailQueueService } = await import('../emailQueue');
            const requesterEmailQueueId = await emailQueueService.queueEmail({
              to: requester.email,
              subject: `Your Requisition ${requisition.requisitionNumber} has been approved`,
              text: `Your purchase requisition (${requisition.requisitionNumber}) has been approved. Purchase Order ${purchaseOrder.poNumber} has been raised and Finance will issue it to the supplier.`,
              html: `
                <h1>Requisition Approved</h1>
                <p>Dear ${htmlEscape(String(requester.firstName || 'User'))},</p>
                <p>We are pleased to inform you that your purchase requisition has been approved:</p>
                <ul>
                  <li><strong>Requisition Number:</strong> ${htmlEscape(String(requisition.requisitionNumber))}</li>
                  <li><strong>Purchase Order Number:</strong> ${htmlEscape(String(purchaseOrder.poNumber))}</li>
                  <li><strong>Project:</strong> ${htmlEscape(String(project.name))}</li>
                  <li><strong>Supplier:</strong> ${htmlEscape(String(supplier.name))}</li>
                  <li><strong>Total Amount:</strong> £${htmlEscape(String(purchaseOrder.totalAmount))}</li>
                </ul>
                <p>Purchase order ${htmlEscape(String(purchaseOrder.poNumber))} has been raised. Finance will issue it and send it to the supplier.</p>
                <p>Regards,<br>${htmlEscape(await companyName())}</p>
              `,
              emailType: 'requisition_approval',
              entityId: requisition.id,
              createdBy: req.user.id
            });

            console.log(`Approval email to requester queued (ID: ${requesterEmailQueueId})`);
          }
        } catch (emailError) {
          console.error('Non-fatal: approval notification email failed:', emailError);
        }

        invalidateCache('/api/requisitions');
        invalidateCache('/api/dashboard');
        invalidateCache('/api/purchase-orders');
        return res.json({
          requisition: updatedRequisition,
          purchaseOrder
        });
      } else if (status === 'contracts_approved') {
        // Contracts manager has approved - notify requester and the financial controller(s)
        const userId = req.user.id;
        try {
          const user = await storage.getUser(userId);
          const requester = await storage.getUser(requisition.requestedById!);

          if (user && requester) {
            // Import notification service
            const { notificationService } = await import('../notificationService');

            // Notify requester that contracts manager approved their requisition
            await notificationService.notifyContractsApprovalConfirmation(
              requisition.id,
              requisition.requisitionNumber,
              requisition.requestedById!,
              user.firstName + ' ' + user.lastName
            );

            // Notify financial controller(s) that the requisition is ready for their review
            await notificationService.notifyContractsManagerApproval(
              requisition.id,
              requisition.requisitionNumber,
              user.firstName + ' ' + user.lastName,
              requisition.totalAmount.toString()
            );

            // Get project and supplier details for email
            const project = await storage.getProject(requisition.projectId);
            const supplier = await vendorForRequisition(requisition);

            if (project && supplier) {
              // Import email service and PDF generator
              const { emailQueueService } = await import('../emailQueue');
              const { generatePDF } = await import('../pdf');

              // Generate PDF for attachment
              const requisitionItems = await storage.getRequisitionItems(requisition.id);
              const pdfBuffer = await generatePDF('requisition', {
                requisition,
                deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
                items: requisitionItems,
                project,
                supplier,
                user: requester
              });

              // Approver display name (falls back to email if no name set)
              const approverName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Approver';

              // Send email notification to procurement about the approval
              const procurementEmail = await companyProcurementEmail();
              const procurementEmailQueueId = await emailQueueService.queueEmail({
                to: procurementEmail,
                cc: requester.email,
                subject: `Requisition ${requisition.requisitionNumber} Approved by ${approverName}`,
                text: `Purchase requisition ${requisition.requisitionNumber} has been approved by ${approverName} and is now ready for Financial Controller review.`,
                html: `
                  <h1>Requisition Approved by ${htmlEscape(String(approverName))}</h1>
                  <p>A purchase requisition has been approved and is ready for the next stage of processing:</p>
                  <ul>
                    <li><strong>Requisition Number:</strong> ${htmlEscape(String(requisition.requisitionNumber))}</li>
                    <li><strong>Project:</strong> ${htmlEscape(String(project.name))} (${htmlEscape(String(project.contractNumber || 'No contract number'))})</li>
                    <li><strong>Supplier:</strong> ${htmlEscape(String(supplier.name))}</li>
                    <li><strong>Total Amount:</strong> £${htmlEscape(String(requisition.totalAmount))}</li>
                    <li><strong>Requested By:</strong> ${htmlEscape(String(requester.firstName || ''))} ${htmlEscape(String(requester.lastName || ''))} (${htmlEscape(String(requester.email))})</li>
                    <li><strong>Approved By:</strong> ${htmlEscape(String(approverName))}</li>
                    <li><strong>Status:</strong> Ready for Financial Controller Review</li>
                  </ul>
                  <p><strong>Next Action:</strong> This requisition is now ready for Financial Controller review before it proceeds to the finance team.</p>
                  <p>For any questions, please contact ${htmlEscape(await companyName())}.</p>
                `,
                attachments: [
                  {
                    filename: `${requisition.requisitionNumber}-approved.pdf`,
                    content: pdfBuffer
                  }
                ],
                emailType: 'requisition_approval_notification',
                entityId: requisition.id,
                createdBy: req.user.id
              });

              console.log(`Procurement approval notification queued (ID: ${procurementEmailQueueId})`);

              // Send email notification to requester about contracts approval
              const contractsApprovalEmailQueueId = await emailQueueService.queueEmail({
                to: requester.email || 'requester@example.com',
                subject: `Your Requisition ${requisition.requisitionNumber} approved by ${approverName}`,
                text: `Your purchase requisition (${requisition.requisitionNumber}) has been approved by ${approverName} and is now with the Financial Controller for review.`,
                html: `
                  <h1>Approval Received</h1>
                  <p>Dear ${htmlEscape(String(requester.firstName || 'User'))},</p>
                  <p>Good news! Your purchase requisition has been approved by ${htmlEscape(String(approverName))} and is progressing through the approval process:</p>
                  <ul>
                    <li><strong>Requisition Number:</strong> ${htmlEscape(String(requisition.requisitionNumber))}</li>
                    <li><strong>Total Amount:</strong> £${htmlEscape(String(requisition.totalAmount))}</li>
                    <li><strong>Approved by:</strong> ${htmlEscape(String(approverName))}</li>
                    <li><strong>Next Step:</strong> Financial Controller Review</li>
                  </ul>
                  <p>Your requisition is now with the Financial Controller for review before it proceeds to the finance team.</p>
                  <p>Regards,<br>${htmlEscape(await companyName())}</p>
                `,
                emailType: 'requisition_contracts_approval',
                entityId: requisition.id,
                createdBy: req.user.id
              });

              console.log(`Contracts approval email to requester queued (ID: ${contractsApprovalEmailQueueId})`);
            }
          }
        } catch (emailError) {
          console.error('Non-fatal: contracts approval notification failed:', emailError);
        }
      } else if (status === 'financial_controller_approved') {
        // Financial controller has approved with an allocation note - notify and email the finance team
        const userId = req.user.id;
        const note = financialControllerNote.trim();
        try {
          const user = await storage.getUser(userId);
          const requester = await storage.getUser(requisition.requestedById!);

          if (user) {
            const { notificationService } = await import('../notificationService');
            const fcName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Financial Controller';

            // In-app notify finance/admin that the requisition is ready for final approval + PO, including the note
            await notificationService.notifyFinancialControllerApproval(
              requisition.id,
              requisition.requisitionNumber,
              fcName,
              requisition.totalAmount.toString(),
              note
            );

            // Confirm to the requester that the requisition is progressing
            if (requester) {
              await notificationService.notifyStatusChange(
                requisition.requestedById!,
                'requisition',
                requisition.id,
                requisition.requisitionNumber,
                'contracts_approved',
                'financial_controller_approved'
              );
            }

            const project = await storage.getProject(requisition.projectId);
            const supplier = await vendorForRequisition(requisition);

            if (project && supplier && requester) {
              const { emailQueueService } = await import('../emailQueue');
              const { generatePDF } = await import('../pdf');

              const requisitionItems = await storage.getRequisitionItems(requisition.id);
              const pdfBuffer = await generatePDF('requisition', {
                requisition,
                deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
                items: requisitionItems,
                project,
                supplier,
                user: requester
              });

              // Build the finance team recipient list (finance + admin users)
              const allUsers = await storage.getCompanyUsers();
              const financeRecipients = allUsers
                .filter(u => (u.role === 'finance' || u.role === 'admin') && u.isActive !== false && u.email)
                .map(u => u.email);
              const toAddress = financeRecipients.length > 0
                ? financeRecipients.join(', ')
                : (await companyProcurementEmail());

              const financeEmailQueueId = await emailQueueService.queueEmail({
                to: toAddress,
                subject: `Requisition ${requisition.requisitionNumber} ready for PO — approved by ${fcName}`,
                text: `Purchase requisition ${requisition.requisitionNumber} has been approved by the Financial Controller (${fcName}) and is ready for final finance approval and purchase order creation.${note ? `\n\nAllocation note from the Financial Controller:\n${note}` : ''}`,
                html: `
                  <h1>Requisition Ready for Finance / PO</h1>
                  <p>Purchase requisition <strong>${htmlEscape(String(requisition.requisitionNumber))}</strong> has been approved by the Financial Controller and is ready for final finance approval and purchase order creation:</p>
                  <ul>
                    <li><strong>Requisition Number:</strong> ${htmlEscape(String(requisition.requisitionNumber))}</li>
                    <li><strong>Project:</strong> ${htmlEscape(String(project.name))} (${htmlEscape(String(project.contractNumber || 'No contract number'))})</li>
                    <li><strong>Supplier:</strong> ${htmlEscape(String(supplier.name))}</li>
                    <li><strong>Total Amount:</strong> £${htmlEscape(String(requisition.totalAmount))}</li>
                    <li><strong>Requested By:</strong> ${htmlEscape(String(requester.firstName || ''))} ${htmlEscape(String(requester.lastName || ''))} (${htmlEscape(String(requester.email))})</li>
                    <li><strong>Approved By (Financial Controller):</strong> ${htmlEscape(String(fcName))}</li>
                  </ul>
                  ${note ? `<div style="background-color:#eef2ff;border-left:4px solid #6366f1;padding:12px 16px;margin:16px 0;border-radius:6px;">
                    <p style="margin:0 0 4px 0;"><strong>Allocation note for the Finance Team:</strong></p>
                    <p style="margin:0;white-space:pre-wrap;">${htmlEscape(String(note))}</p>
                  </div>` : ''}
                  <p><strong>Next Action:</strong> Finance to give final approval and create the purchase order.</p>
                  <p>For any questions, please contact ${htmlEscape(await companyName())}.</p>
                `,
                attachments: [
                  {
                    filename: `${requisition.requisitionNumber}-fc-approved.pdf`,
                    content: pdfBuffer
                  }
                ],
                emailType: 'requisition_financial_controller_approval',
                entityId: requisition.id,
                createdBy: req.user.id
              });

              console.log(`Finance notification (FC approval) queued (ID: ${financeEmailQueueId})`);
            }
          }
        } catch (emailError) {
          console.error('Non-fatal: financial controller approval notification failed:', emailError);
        }
      } else if (status === 'rejected') {
        // Send email notification about rejection
        // Handle both standard auth and claims-based auth
        const userId = req.user.id || req.user.claims?.sub;
        try {
          const user = await storage.getUser(userId);
          const requester = await storage.getUser(requisition.requestedById!);
          const project = await storage.getProject(requisition.projectId);

          if (requester && project && user) {
            // Import notification service for rejection
            const { notificationService } = await import('../notificationService');

            // Notify about rejection with enhanced info
            await notificationService.notifyRequisitionRejected(
              requisition.id,
              requisition.requisitionNumber,
              requisition.requestedById!,
              rejectionReason,
              user.firstName + ' ' + user.lastName
            );

            // Send rejection email to requester with reason immediately
            const { emailQueueService } = await import('../emailQueue');
            const rejectionEmailQueueId = await emailQueueService.queueEmail({
              to: requester.email || 'requester@example.com',
              subject: `Your Requisition ${requisition.requisitionNumber} has been rejected`,
              text: `Your purchase requisition (${requisition.requisitionNumber}) has been rejected. Reason: ${rejectionReason}`,
              html: `
                <h1>Requisition Rejected</h1>
                <p>Dear ${htmlEscape(String(requester.firstName || 'User'))},</p>
                <p>We regret to inform you that your purchase requisition has been rejected:</p>
                <ul>
                  <li><strong>Requisition Number:</strong> ${htmlEscape(String(requisition.requisitionNumber))}</li>
                  <li><strong>Project:</strong> ${htmlEscape(String(project.name))}</li>
                  <li><strong>Total Amount:</strong> £${htmlEscape(String(requisition.totalAmount))}</li>
                  <li><strong>Rejected by:</strong> ${htmlEscape(String(user.firstName))} ${htmlEscape(String(user.lastName))}</li>
                </ul>
                <p><strong>Reason for rejection:</strong> ${htmlEscape(String(rejectionReason))}</p>
                <p>If you need any clarification, please contact the ${role === 'contracts_manager' ? 'contracts' : 'finance'} department.</p>
                <p>Regards,<br>${htmlEscape(await companyName())}</p>
              `,
              emailType: 'requisition_rejection',
              entityId: requisition.id,
              createdBy: req.user.id
            });

            console.log(`Rejection email to requester queued (ID: ${rejectionEmailQueueId})`);
          }
        } catch (emailError) {
          console.error('Non-fatal: rejection notification email failed:', emailError);
        }
      }
      
      invalidateCache('/api/requisitions');
      invalidateCache('/api/dashboard');
      res.json(updatedRequisition);
    } catch (error) {
      console.error("Error updating requisition status:", error);
      console.error("Error details:", error instanceof Error ? error.message : String(error));
      console.error("Error stack:", error instanceof Error ? error.stack : 'No stack trace');
      
      // Log the specific error to help debug
      await ErrorLogger.logError(
        error instanceof Error ? error : new Error(String(error)),
        req.user?.id,
        req.user?.email,
        req.originalUrl,
        { endpoint: req.path, method: req.method, statusCode: 500 }
      );
      
      res.status(500).json({ message: "Failed to update requisition status" });
    }
  });
}
