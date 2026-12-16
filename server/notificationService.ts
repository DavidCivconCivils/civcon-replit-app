import { storage } from "./storage";
import type { InsertNotification, User } from "@shared/schema";
import { sendEmail } from "./email";
import { escapeHtml } from "./htmlEscape";
import { getAppBaseUrl } from "./appUrl";
import { activeUsersWithPermission } from "./permissions";

/** Active users with an email address, in any of `roles`. */
export function activeUsersInRoles(users: User[], roles: string[]): User[] {
  return users.filter(u => u.isActive && !!u.email?.trim() && roles.includes(u.role));
}

/** Users in `primaryRoles`, or the fallback roles when nobody active holds a primary role. */
export function approvalRecipients(users: User[], primaryRoles: string[], fallbackRoles: string[] = ['finance', 'admin']): User[] {
  const primary = activeUsersInRoles(users, primaryRoles);
  return primary.length > 0 ? primary : activeUsersInRoles(users, fallbackRoles);
}

/**
 * Who raises POs for the active company: its users holding purchase_orders.create.
 * If it has none, every admin is told instead so the requisition isn't lost.
 */
export async function poRaisers(): Promise<User[]> {
  const linked = await activeUsersWithPermission(await storage.getCompanyUsers(), ['purchase_orders.create']);
  const raisers = linked.filter(u => !!u.email?.trim());
  if (raisers.length > 0) return raisers;
  console.warn('[notifications] No user with access to this company can raise purchase orders; telling the admins instead. Check Settings > Companies.');
  return activeUsersInRoles(await storage.getUsers(), ['admin']);
}

export class NotificationService {
  /**
   * Create notification for requisition approval request - now goes to contracts managers first
   */
  async notifyRequisitionApproval(requisitionId: number, requisitionNumber: string, requestedByName: string, totalAmount: string, approver: 'contracts_manager' | 'financial_controller' = 'contracts_manager') {
    // Whoever approves next (finance/admin when there are none). Companies that skip the
    // contracts step go straight to the Financial Controller.
    const targetUsers = approvalRecipients(await storage.getCompanyUsers(), [approver]);
    const stage = approver === 'financial_controller' ? 'Financial Controller' : 'Contracts Manager';
    const shortStage = approver === 'financial_controller' ? 'Financial Controller' : 'Contracts';

    const notifications: InsertNotification[] = targetUsers.map(user => ({
      userId: user.id,
      type: 'requisition_approval',
      title: `New Requisition Requires ${shortStage} Approval`,
      message: `${requestedByName} has submitted requisition ${requisitionNumber} for £${totalAmount} requiring ${stage} approval.`,
      entityType: 'requisition',
      entityId: requisitionId,
      actionUrl: `/requisitions`,
      priority: 'high'
    }));

    // Create all notifications
    for (const notification of notifications) {
      await storage.createNotification(notification);
    }

    // Email the same people
    const reviewUrl = `${getAppBaseUrl()}/requisitions`;
    const name = escapeHtml(requestedByName);
    const number = escapeHtml(requisitionNumber);
    const amount = escapeHtml(totalAmount);
    for (const user of targetUsers) {
      const userName = user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Team Member';
      const result = await sendEmail({
        to: user.email,
        subject: `New Requisition Requires Your Approval - ${requisitionNumber}`,
        text: `Hello ${userName},\n\n${requestedByName} has submitted a new requisition that requires your approval:\n\nRequisition Number: ${requisitionNumber}\nSubmitted by: ${requestedByName}\nTotal Amount: £${totalAmount}\nStatus: Pending ${stage} Approval\n\nPlease review and approve this requisition so it can proceed to Finance for final approval.\n\nView at: ${reviewUrl}\n\nThis is an automated notification from Civcon Office Procurement System.`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #2563eb;">New Requisition Requires ${shortStage} Approval</h2>
              
              <p>Hello ${escapeHtml(userName)},</p>
              
              <p><strong>${name}</strong> has submitted a new requisition that requires your approval:</p>
              
              <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
                <p><strong>Requisition Number:</strong> ${number}</p>
                <p><strong>Submitted by:</strong> ${name}</p>
                <p><strong>Total Amount:</strong> £${amount}</p>
                <p><strong>Status:</strong> Pending ${stage} Approval</p>
              </div>
              
              <p>Please review and approve this requisition so it can proceed to Finance for final approval.</p>
              
              <div style="margin: 30px 0;">
                <a href="${escapeHtml(reviewUrl)}" 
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
      if (!result.success) {
        console.error(`Failed to queue approval email to user ${user.id} for requisition ${requisitionNumber}: ${result.error}`);
      }
    }
  }

  /**
   * Create notification for contracts manager approval (new step in workflow)
   * Targets the financial controller(s) who review before finance.
   */
  async notifyContractsManagerApproval(requisitionId: number, requisitionNumber: string, contractsManagerName: string, totalAmount: string) {
    // Active financial controllers, or finance/admin when there are none
    const targetUsers = approvalRecipients(await storage.getCompanyUsers(), ['financial_controller']);

    const notifications: InsertNotification[] = targetUsers.map(user => ({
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
   * Create notification for financial controller approval - notifies whoever raises POs
   * that the requisition is ready, including the allocation note. Returns those users.
   */
  async notifyFinancialControllerApproval(requisitionId: number, requisitionNumber: string, financialControllerName: string, totalAmount: string, note: string) {
    const raisers = await poRaisers();

    const notifications: InsertNotification[] = raisers.map(user => ({
      userId: user.id,
      type: 'requisition_approval',
      title: `Requisition Ready for Finance / PO`,
      message: `${financialControllerName} has approved requisition ${requisitionNumber} for £${totalAmount}.${note ? ` Allocation note: ${note}` : ''}`,
      entityType: 'requisition',
      entityId: requisitionId,
      actionUrl: `/orders?tab=ready-for-po`,
      priority: 'high'
    }));

    for (const notification of notifications) {
      await storage.createNotification(notification);
    }
    return raisers;
  }

  /**
   * Create notification for purchase order assignment
   */
  async notifyPurchaseOrderAssigned(purchaseOrderId: number, poNumber: string, assignedToUserId: string, totalAmount: string) {
    const notification: InsertNotification = {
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
  async notifyStatusChange(userId: string, entityType: 'requisition' | 'purchase_order', entityId: number, entityNumber: string, oldStatus: string, newStatus: string) {
    const notification: InsertNotification = {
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
  async notifyRequisitionRejected(requisitionId: number, requisitionNumber: string, requestedByUserId: string, reason?: string, rejectedBy?: string) {
    const notification: InsertNotification = {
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
  async notifyContractsApprovalConfirmation(requisitionId: number, requisitionNumber: string, requestedByUserId: string, contractsManagerName: string) {
    const notification: InsertNotification = {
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
  async notifyProjectAssignment(userId: string, projectId: number, projectName: string) {
    const notification: InsertNotification = {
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
   * Create notification for email failed
   */
  async notifyEmailFailed(userId: string, emailType: string, entityId: number, recipient: string, errorMessage: string) {
    const notification: InsertNotification = {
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
    } catch (error) {
      console.error("Failed to create email failed notification:", error);
    }
  }

  /**
   * Create notification for bulk email processing
   */
  async notifyBulkEmailProcessed(userId: string, queued: number, failed: number, total: number) {
    let message = '';
    let type: 'info' | 'success' | 'warning' | 'error' = 'info';
    let priority: 'low' | 'medium' | 'high' = 'medium';
    
    if (failed === 0) {
      message = `Successfully queued ${queued} purchase order emails for sending`;
      type = 'success';
      priority = 'low';
    } else if (queued === 0) {
      message = `Failed to queue ${failed} purchase order emails`;
      type = 'error';
      priority = 'high';
    } else {
      message = `Bulk email processing: ${queued} queued, ${failed} failed out of ${total} total`;
      type = 'warning';
      priority = 'medium';
    }

    const notification: InsertNotification = {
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
    } catch (error) {
      console.error("Failed to create bulk email notification:", error);
    }
  }

  /**
   * Create sample notifications for testing
   */
  async createSampleNotifications(userId: string) {
    const sampleNotifications: InsertNotification[] = [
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