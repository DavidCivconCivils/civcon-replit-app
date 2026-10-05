import { storage } from "./storage";
import { sendEmail } from "./email";
export class NotificationService {
    /**
     * Create notification for requisition approval request - now goes to contracts managers first
     */
    async notifyRequisitionApproval(requisitionId, requisitionNumber, requestedByName, totalAmount) {
        // Get all contracts manager users (new workflow)
        const users = await storage.getUsers();
        const contractsManagers = users.filter(user => user.role === 'contracts_manager');
        // Fallback to finance/admin if no contracts managers exist yet
        const targetUsers = contractsManagers.length > 0 ? contractsManagers : users.filter(user => user.role === 'finance' || user.role === 'admin');
        const notifications = targetUsers.map(user => ({
            userId: user.id,
            type: 'requisition_approval',
            title: `New Requisition Requires Contracts Approval`,
            message: `${requestedByName} has submitted requisition ${requisitionNumber} for £${totalAmount} requiring contracts manager approval.`,
            entityType: 'requisition',
            entityId: requisitionId,
            actionUrl: `/requisitions`,
            priority: 'high'
        }));
        // Create all notifications
        for (const notification of notifications) {
            await storage.createNotification(notification);
        }
        // Send emails to contracts managers
        for (const user of targetUsers) {
            try {
                const userName = user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Team Member';
                await sendEmail({
                    to: user.email,
                    subject: `New Requisition Requires Your Approval - ${requisitionNumber}`,
                    text: `Hello ${userName},\n\n${requestedByName} has submitted a new requisition that requires your approval:\n\nRequisition Number: ${requisitionNumber}\nSubmitted by: ${requestedByName}\nTotal Amount: £${totalAmount}\nStatus: Pending Contracts Manager Approval\n\nPlease review and approve this requisition so it can proceed to Finance for final approval.\n\nView at: ${process.env.BASE_URL || 'https://civcon-office.replit.app'}/requisitions\n\nThis is an automated notification from Civcon Office Procurement System.`,
                    html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #2563eb;">New Requisition Requires Contracts Approval</h2>
              
              <p>Hello ${userName},</p>
              
              <p><strong>${requestedByName}</strong> has submitted a new requisition that requires your approval:</p>
              
              <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
                <p><strong>Requisition Number:</strong> ${requisitionNumber}</p>
                <p><strong>Submitted by:</strong> ${requestedByName}</p>
                <p><strong>Total Amount:</strong> £${totalAmount}</p>
                <p><strong>Status:</strong> Pending Contracts Manager Approval</p>
              </div>
              
              <p>Please review and approve this requisition so it can proceed to Finance for final approval.</p>
              
              <div style="margin: 30px 0;">
                <a href="${process.env.BASE_URL || 'https://civcon-office.replit.app'}/requisitions" 
                   style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
                  Review Requisition
                </a>
              </div>
              
              <p style="color: #666; font-size: 14px;">
                This is an automated notification from Civcon Office Procurement System.
              </p>
            </div>
          `,
                    emailType: 'requisition_approval',
                    entityId: requisitionId
                });
                console.log(`Email sent to contracts manager ${user.email} for requisition ${requisitionNumber}`);
            }
            catch (error) {
                console.error(`Failed to send email to ${user.email}:`, error);
            }
        }
    }
    /**
     * Create notification for contracts manager approval (new step in workflow)
     * Targets the financial controller(s) who review before finance.
     */
    async notifyContractsManagerApproval(requisitionId, requisitionNumber, contractsManagerName, totalAmount) {
        // Get all financial controller users (fallback to finance/admin if none exist yet)
        const users = await storage.getUsers();
        const financialControllers = users.filter(user => user.role === 'financial_controller');
        const targetUsers = financialControllers.length > 0
            ? financialControllers
            : users.filter(user => user.role === 'finance' || user.role === 'admin');
        const notifications = targetUsers.map(user => ({
            userId: user.id,
            type: 'requisition_approval',
            title: `Requisition Ready for Financial Controller Review`,
            message: `${contractsManagerName} has approved requisition ${requisitionNumber} for £${totalAmount}. Ready for Financial Controller review.`,
            entityType: 'requisition',
            entityId: requisitionId,
            actionUrl: `/requisitions`,
            priority: 'high'
        }));
        // Create all notifications
        for (const notification of notifications) {
            await storage.createNotification(notification);
        }
    }
    /**
     * Create notification for financial controller approval - notifies finance/admin
     * that the requisition is ready for final approval + PO, including the allocation note.
     */
    async notifyFinancialControllerApproval(requisitionId, requisitionNumber, financialControllerName, totalAmount, note) {
        const users = await storage.getUsers();
        const financeAdminUsers = users.filter(user => user.role === 'finance' || user.role === 'admin');
        const notifications = financeAdminUsers.map(user => ({
            userId: user.id,
            type: 'requisition_approval',
            title: `Requisition Ready for Finance / PO`,
            message: `${financialControllerName} has approved requisition ${requisitionNumber} for £${totalAmount}. Allocation note: ${note}`,
            entityType: 'requisition',
            entityId: requisitionId,
            actionUrl: `/requisitions`,
            priority: 'high'
        }));
        for (const notification of notifications) {
            await storage.createNotification(notification);
        }
    }
    /**
     * Create notification for purchase order assignment
     */
    async notifyPurchaseOrderAssigned(purchaseOrderId, poNumber, assignedToUserId, totalAmount) {
        const notification = {
            userId: assignedToUserId,
            type: 'purchase_order_assigned',
            title: `Purchase Order Assigned`,
            message: `Purchase order ${poNumber} (£${totalAmount}) has been assigned to you for processing.`,
            entityType: 'purchase_order',
            entityId: purchaseOrderId,
            actionUrl: `/orders`,
            priority: 'normal'
        };
        await storage.createNotification(notification);
    }
    /**
     * Create notification for status changes
     */
    async notifyStatusChange(userId, entityType, entityId, entityNumber, oldStatus, newStatus) {
        const notification = {
            userId: userId,
            type: 'status_change',
            title: `${entityType === 'requisition' ? 'Requisition' : 'Purchase Order'} Status Updated`,
            message: `${entityNumber} status changed from "${oldStatus}" to "${newStatus}".`,
            entityType: entityType,
            entityId: entityId,
            actionUrl: entityType === 'requisition' ? `/requisitions` : `/orders`,
            priority: newStatus === 'approved' ? 'high' : 'normal'
        };
        await storage.createNotification(notification);
    }
    /**
     * Create notification for requisition rejection (updated for contracts manager workflow)
     */
    async notifyRequisitionRejected(requisitionId, requisitionNumber, requestedByUserId, reason, rejectedBy) {
        const notification = {
            userId: requestedByUserId,
            type: 'status_change',
            title: `Requisition Rejected`,
            message: `Your requisition ${requisitionNumber} has been rejected${rejectedBy ? ` by ${rejectedBy}` : ''}.${reason ? ` Reason: ${reason}` : ''}`,
            entityType: 'requisition',
            entityId: requisitionId,
            actionUrl: `/requisitions`,
            priority: 'high'
        };
        await storage.createNotification(notification);
    }
    /**
     * Create notification for contracts manager approval confirmation
     */
    async notifyContractsApprovalConfirmation(requisitionId, requisitionNumber, requestedByUserId, contractsManagerName) {
        const notification = {
            userId: requestedByUserId,
            type: 'status_change',
            title: `Requisition Approved by Contracts`,
            message: `Your requisition ${requisitionNumber} has been approved by ${contractsManagerName} and is now with Finance for final approval.`,
            entityType: 'requisition',
            entityId: requisitionId,
            actionUrl: `/requisitions`,
            priority: 'normal'
        };
        await storage.createNotification(notification);
    }
    /**
     * Create notification for new project assignment
     */
    async notifyProjectAssignment(userId, projectId, projectName) {
        const notification = {
            userId: userId,
            type: 'project_assignment',
            title: `Assigned to New Project`,
            message: `You have been assigned to project: ${projectName}`,
            entityType: 'project',
            entityId: projectId,
            actionUrl: `/projects`,
            priority: 'normal'
        };
        await storage.createNotification(notification);
    }
    /**
     * Create notification for email queued
     */
    async notifyEmailQueued(userId, emailType, entityId, recipient) {
        const notification = {
            userId: userId,
            title: "Email Queued",
            message: `Your ${emailType} email to ${recipient} has been queued for sending`,
            type: "info",
            priority: "low",
            entityType: emailType,
            entityId: entityId,
        };
        try {
            await storage.createNotification(notification);
            console.log(`Email queued notification created for user ${userId}`);
        }
        catch (error) {
            console.error("Failed to create email queued notification:", error);
        }
    }
    /**
     * Create notification for email sent successfully
     */
    async notifyEmailSent(userId, emailType, entityId, recipient) {
        const notification = {
            userId: userId,
            title: "Email Sent Successfully",
            message: `Your ${emailType} email to ${recipient} has been sent successfully`,
            type: "success",
            priority: "low",
            entityType: emailType,
            entityId: entityId,
        };
        try {
            await storage.createNotification(notification);
            console.log(`Email sent notification created for user ${userId}`);
        }
        catch (error) {
            console.error("Failed to create email sent notification:", error);
        }
    }
    /**
     * Create notification for email failed
     */
    async notifyEmailFailed(userId, emailType, entityId, recipient, errorMessage) {
        const notification = {
            userId: userId,
            title: "Email Failed",
            message: `Your ${emailType} email to ${recipient} failed to send: ${errorMessage}`,
            type: "error",
            priority: "medium",
            entityType: emailType,
            entityId: entityId,
        };
        try {
            await storage.createNotification(notification);
            console.log(`Email failed notification created for user ${userId}`);
        }
        catch (error) {
            console.error("Failed to create email failed notification:", error);
        }
    }
    /**
     * Create notification for bulk email processing
     */
    async notifyBulkEmailProcessed(userId, queued, failed, total) {
        let message = '';
        let type = 'info';
        let priority = 'medium';
        if (failed === 0) {
            message = `Successfully queued ${queued} purchase order emails for sending`;
            type = 'success';
            priority = 'low';
        }
        else if (queued === 0) {
            message = `Failed to queue ${failed} purchase order emails`;
            type = 'error';
            priority = 'high';
        }
        else {
            message = `Bulk email processing: ${queued} queued, ${failed} failed out of ${total} total`;
            type = 'warning';
            priority = 'medium';
        }
        const notification = {
            userId: userId,
            title: "Bulk Email Processing Complete",
            message,
            type,
            priority,
            entityType: "bulk_email",
            entityId: total,
        };
        try {
            await storage.createNotification(notification);
            console.log(`Bulk email notification created for user ${userId}: ${queued} queued, ${failed} failed`);
        }
        catch (error) {
            console.error("Failed to create bulk email notification:", error);
        }
    }
    /**
     * Create sample notifications for testing
     */
    async createSampleNotifications(userId) {
        const sampleNotifications = [
            {
                userId: userId,
                type: 'requisition_approval',
                title: 'New Requisition Requires Approval',
                message: 'David Miguel has submitted requisition REQ-2025-0029 for £2,450.00 requiring your approval.',
                entityType: 'requisition',
                entityId: 29,
                actionUrl: '/requisitions',
                priority: 'high'
            },
            {
                userId: userId,
                type: 'purchase_order_assigned',
                title: 'Purchase Order Assigned',
                message: 'Purchase order PO-CCE9142 (£1,750.50) has been assigned to you for processing.',
                entityType: 'purchase_order',
                entityId: 12,
                actionUrl: '/orders',
                priority: 'normal'
            },
            {
                userId: userId,
                type: 'status_change',
                title: 'Requisition Status Updated',
                message: 'REQ-2025-0028 status changed from "pending" to "approved".',
                entityType: 'requisition',
                entityId: 28,
                actionUrl: '/requisitions',
                priority: 'normal'
            }
        ];
        for (const notification of sampleNotifications) {
            await storage.createNotification(notification);
        }
    }
}
export const notificationService = new NotificationService();
