import { db } from "./db";
import { emailQueue, emailLogs, emailTracking, InsertEmailQueue, InsertEmailLog } from "@shared/schema";
import { eq, and, lte, sql, inArray } from "drizzle-orm";
import nodemailer from 'nodemailer';
import { storage } from "./storage";
import { notificationService } from "./notificationService";

interface EmailOptions {
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: {
    filename: string;
    content: Buffer;
  }[];
}

// Background email processing service
class EmailQueueService {
  private isProcessing = false;
  private transporter!: nodemailer.Transporter;

  constructor() {
    this.initializeTransporter();
    this.startQueueProcessor();
  }

  private initializeTransporter() {
    // Use ONLY environment variables for email configuration - NO HARDCODED VALUES
    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;
    const smtpHost = process.env.EMAIL_HOST;
    const smtpPort = parseInt(process.env.EMAIL_PORT || '587');

    if (!emailUser || !emailPass || !smtpHost) {
      console.error('All email environment variables (EMAIL_USER, EMAIL_PASS, EMAIL_HOST) are required for email functionality');
      throw new Error('Missing required email environment variables');
    }

    console.log(`Email configuration: Host=${smtpHost}, Port=${smtpPort}, User=${emailUser}`);
    
    this.transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: false, // Use STARTTLS
      requireTLS: true,
      auth: {
        user: emailUser,
        pass: emailPass
      },
      tls: {
        ciphers: 'SSLv3',
        rejectUnauthorized: false
      },
      debug: true, // Enable debug logs
      logger: true // Enable logging
    });
  }

  // Send email immediately without queuing
  async sendEmailImmediately(options: EmailOptions & {
    emailType: string;
    entityId?: number;
    createdBy?: string;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      console.log(`IMMEDIATE EMAIL SEND: ${options.subject} to ${options.to}`);
      console.log(`EMAIL TYPE: ${options.emailType}, ENTITY ID: ${options.entityId}, CREATED BY: ${options.createdBy}`);
      
      // Generate tracking token and add tracking to emails
      const TrackingService = (await import('./trackingService')).default;
      const trackingToken = TrackingService.generateTrackingToken();
      
      // Get base URL for tracking
      const baseUrl = process.env.REPLIT_DEV_DOMAIN ? 
        `https://${process.env.REPLIT_DEV_DOMAIN}` : 
        'http://localhost:5000';
      
      // Embed tracking pixel in HTML content
      let htmlContent = options.html;
      if (htmlContent) {
        const pixelUrl = TrackingService.createPixelUrl(baseUrl, trackingToken);
        htmlContent = TrackingService.embedTrackingPixel(htmlContent, pixelUrl);
      }
      
      // Prepare attachments and replace PDF references with tracked URLs
      let attachments: any[] = [];
      if (options.attachments) {
        attachments = options.attachments.map(att => ({
          filename: att.filename,
          content: att.content
        }));
        
        // Replace PDF attachment URLs in HTML with tracked URLs
        if (htmlContent) {
          htmlContent = TrackingService.replaceAttachmentUrlsWithTracked(
            htmlContent, trackingToken, baseUrl, options.attachments
          );
        }
      }

      // Send the email immediately with tracking
      const result = await this.transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: options.to,
        cc: options.cc,
        bcc: options.bcc,
        subject: options.subject,
        text: options.text,
        html: htmlContent, // Use modified HTML with tracking
        attachments: attachments
      });

      console.log(`IMMEDIATE EMAIL SUCCESS - Message ID: ${result.messageId} to ${options.to}`);
      
      // Log the email immediately with tracking token
      const emailLogId = await this.logEmail({
        to: options.to,
        cc: options.cc,
        bcc: options.bcc,
        subject: options.subject,
        emailType: options.emailType,
        entityId: options.entityId,
        userId: options.createdBy,
        status: 'sent',
        messageId: result.messageId,
        trackingToken: trackingToken
      });
      
      // Broadcast real-time update for immediate email sent
      const broadcast = (global as any).broadcast;
      if (broadcast) {
        broadcast({
          type: 'email_sent_immediate',
          data: {
            to: options.to,
            subject: options.subject,
            emailType: options.emailType,
            entityId: options.entityId,
            status: 'sent',
            messageId: result.messageId,
            timestamp: new Date().toISOString()
          }
        });
      }
      
      // Create notification for immediate email sent
      if (options.createdBy) {
        try {
          await notificationService.notifyEmailSent(
            options.createdBy,
            options.emailType,
            options.entityId || 0,
            options.to
          );
        } catch (error) {
          console.error('Failed to create email sent notification:', error);
        }
      }
      
      return { success: true, messageId: result.messageId };
    } catch (error) {
      console.error('IMMEDIATE EMAIL FAILED:', error);
      
      // Log the failed email attempt
      await this.logEmail({
        to: options.to,
        cc: options.cc,
        bcc: options.bcc,
        subject: options.subject,
        emailType: options.emailType,
        entityId: options.entityId,
        userId: options.createdBy,
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Unknown error'
      });
      
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  // Add email to queue for background processing
  async queueEmail(options: EmailOptions & {
    emailType: string;
    entityId?: number;
    createdBy?: string;
  }): Promise<number> {
    try {
      console.log(`Queueing email: ${options.subject} to ${options.to}`);
      
      // Generate tracking token for queued emails
      const TrackingService = (await import('./trackingService')).default;
      const trackingToken = TrackingService.generateTrackingToken();
      
      // Get base URL for tracking
      const baseUrl = process.env.REPLIT_DEV_DOMAIN ? 
        `https://${process.env.REPLIT_DEV_DOMAIN}` : 
        'http://localhost:5000';
      
      // Embed tracking pixel in HTML content
      let htmlContent = options.html;
      if (htmlContent) {
        const pixelUrl = TrackingService.createPixelUrl(baseUrl, trackingToken);
        htmlContent = TrackingService.embedTrackingPixel(htmlContent, pixelUrl);
      }
      
      // Convert attachments to base64 for JSON storage and add tracking
      const attachmentsJson = options.attachments?.map(att => ({
        filename: att.filename,
        content: Buffer.isBuffer(att.content) ? att.content.toString('base64') : att.content
      }));
      
      // Replace PDF attachment URLs in HTML with tracked URLs
      if (htmlContent && options.attachments) {
        htmlContent = TrackingService.replaceAttachmentUrlsWithTracked(
          htmlContent, trackingToken, baseUrl, options.attachments
        );
      }

      const [queueItem] = await db
        .insert(emailQueue)
        .values({
          to: options.to,
          cc: options.cc,
          bcc: options.bcc,
          subject: options.subject,
          text: options.text,
          html: htmlContent, // Use modified HTML with tracking
          attachments: attachmentsJson ? JSON.stringify(attachmentsJson) : null,
          emailType: options.emailType,
          entityId: options.entityId,
          createdBy: options.createdBy,
          status: 'pending'
          // Note: trackingToken will be stored separately in tracking table
        })
        .returning();

      console.log(`Email queued with ID: ${queueItem.id}`);
      
      // Store tracking token reference for when email is processed
      // We'll create a temporary tracking record to link the queue item
      if (options.entityId && options.emailType) {
        try {
          await db.insert(emailTracking).values({
            emailLogId: 0, // Will be updated when email is actually sent
            trackingToken,
            eventType: 'opened', // Placeholder
            entityType: options.emailType,
            entityId: options.entityId,
            recipientEmail: options.to,
            // Store queue reference in a custom field or just keep it simple
          });
          console.log(`Tracking token ${trackingToken} prepared for queue item ${queueItem.id}`);
        } catch (error) {
          console.error('Failed to prepare tracking token:', error);
        }
      }
      
      // Broadcast real-time update for email queued
      const broadcast = (global as any).broadcast;
      if (broadcast) {
        broadcast({
          type: 'email_queued',
          data: {
            id: queueItem.id,
            to: options.to,
            subject: options.subject,
            emailType: options.emailType,
            status: 'pending'
          }
        });
      }
      
      // Create notification for email queued
      if (options.createdBy) {
        try {
          await notificationService.notifyEmailQueued(
            options.createdBy,
            options.emailType,
            options.entityId || 0,
            options.to
          );
        } catch (error) {
          console.error('Failed to create email queued notification:', error);
        }
      }
      
      // Trigger queue processing immediately (non-blocking) for fast delivery
      setImmediate(() => this.processQueue());
      
      return queueItem.id;
    } catch (error) {
      console.error('Failed to queue email:', error);
      throw error;
    }
  }

  // Helper method to log emails directly to email_logs table
  private async logEmail(data: {
    to: string;
    cc?: string;
    bcc?: string;
    subject: string;
    emailType: string;
    entityId?: number;
    userId?: string;
    status: 'sent' | 'failed';
    messageId?: string;
    errorMessage?: string;
    trackingToken?: string;
  }) {
    try {
      const [emailLog] = await db.insert(emailLogs).values({
        to: data.to,
        cc: data.cc,
        bcc: data.bcc,
        subject: data.subject,
        emailType: data.emailType,
        entityId: data.entityId,
        userId: data.userId,
        status: data.status,
        messageId: data.messageId,
        errorMessage: data.errorMessage,
        trackingToken: data.trackingToken, // Store tracking token directly
        sentAt: data.status === 'sent' ? new Date() : null
      }).returning({ id: emailLogs.id });
      
      console.log(`EMAIL LOG CREATED: ${data.status.toUpperCase()} - ${data.subject} to ${data.to}${data.trackingToken ? ` [TRACKING: ${data.trackingToken}]` : ''}`);
      return emailLog.id;
    } catch (error) {
      console.error('Failed to log email:', error);
      throw error;
    }
  }

  // NOTE: logEmailWithTracking removed - trackingToken now stored directly in emailLogs

  // Process pending emails in the queue
  private async processQueue() {
    if (this.isProcessing) {
      return; // Already processing
    }

    this.isProcessing = true;
    console.log('Starting email queue processing...');

    try {
      // First, clean up any emails that are marked as 'sent' but still in queue
      await this.cleanupSentEmails();

      // Get pending emails (up to 10 at a time)
      const pendingEmails = await db
        .select()
        .from(emailQueue)
        .where(
          and(
            eq(emailQueue.status, 'pending'),
            lte(emailQueue.scheduledAt, new Date())
          )
        )
        .limit(10);

      console.log(`Found ${pendingEmails.length} pending emails to process`);

      for (const emailItem of pendingEmails) {
        await this.processEmailItem(emailItem);
      }
    } catch (error) {
      console.error('Error processing email queue:', error);
    } finally {
      this.isProcessing = false;
    }
  }

  // Clean up emails that are marked as 'sent' but still in the queue
  private async cleanupSentEmails() {
    try {
      const sentEmails = await db
        .select()
        .from(emailQueue)
        .where(eq(emailQueue.status, 'sent'));

      if (sentEmails.length > 0) {
        console.log(`Cleaning up ${sentEmails.length} sent emails from queue`);
        
        // Update email logs to remove queueId reference before deleting
        const sentEmailIds = sentEmails.map(email => email.id);
        await db.update(emailLogs)
          .set({ queueId: null })
          .where(inArray(emailLogs.queueId, sentEmailIds));

        // Delete sent emails from queue
        await db.delete(emailQueue)
          .where(eq(emailQueue.status, 'sent'));

        console.log(`Cleaned up ${sentEmails.length} sent emails from queue`);
        return sentEmails.length;
      }
      return 0;
    } catch (error) {
      console.error('Error cleaning up sent emails:', error);
      return 0;
    }
  }

  // Public method for manual cleanup
  async cleanupSentEmailsManually(): Promise<{ cleaned: number }> {
    const cleaned = await this.cleanupSentEmails();
    return { cleaned };
  }

  private async processEmailItem(emailItem: any) {
    try {
      console.log(`Processing email ID ${emailItem.id}: ${emailItem.subject}`);

      // Prepare attachments if any
      let attachments: any[] = [];
      if (emailItem.attachments) {
        try {
          let attachmentsData;
          // Handle both string and already parsed object cases
          if (typeof emailItem.attachments === 'string') {
            attachmentsData = JSON.parse(emailItem.attachments);
          } else {
            attachmentsData = emailItem.attachments;
          }
          
          attachments = attachmentsData.map((att: any) => ({
            filename: att.filename,
            content: Buffer.isBuffer(att.content) ? att.content : Buffer.from(att.content, 'base64')
          }));
        } catch (e) {
          console.error('Failed to parse attachments:', e);
          console.error('Attachment data type:', typeof emailItem.attachments);
          console.error('Attachment data:', String(emailItem.attachments).substring(0, 200));
        }
      }

      // Send the email
      const result = await this.transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: emailItem.to,
        cc: emailItem.cc,
        bcc: emailItem.bcc,
        subject: emailItem.subject,
        text: emailItem.text,
        html: emailItem.html,
        attachments: attachments
      });

      console.log(`Email sent successfully - Message ID: ${result.messageId}`);
      
      // Broadcast real-time update for email sent
      const broadcast = (global as any).broadcast;
      if (broadcast) {
        broadcast({
          type: 'email_sent',
          data: {
            id: emailItem.id,
            to: emailItem.to,
            subject: emailItem.subject,
            status: 'sent'
          }
        });
      }

      // Log the successful email first (without queueId since we'll delete the queue item)
      await storage.createEmailLog({
        to: emailItem.to,
        cc: emailItem.cc,
        bcc: emailItem.bcc,
        subject: emailItem.subject,
        emailType: emailItem.emailType,
        entityId: emailItem.entityId,
        status: 'sent',
        messageId: result.messageId,
        sentBy: emailItem.createdBy,
        queueId: null // Don't link to queue since we're deleting it
      });

      // Delete the email from queue after successful sending
      await db.delete(emailQueue).where(eq(emailQueue.id, emailItem.id));

      console.log(`Email ID ${emailItem.id} processed successfully and removed from queue`);

      // Create notification for email sent successfully
      if (emailItem.createdBy) {
        try {
          await notificationService.notifyEmailSent(
            emailItem.createdBy,
            emailItem.emailType,
            emailItem.entityId || 0,
            emailItem.to
          );
        } catch (error) {
          console.error('Failed to create email sent notification:', error);
        }
      }

    } catch (error) {
      console.error(`Failed to send email ID ${emailItem.id}:`, error);

      // Update retry count and status
      const newRetryCount = emailItem.attempts + 1;
      const status = newRetryCount >= emailItem.maxRetries ? 'failed' : 'pending';
      
      // Broadcast real-time update for email failed (only on final failure)
      if (status === 'failed') {
        const broadcast = (global as any).broadcast;
        if (broadcast) {
          broadcast({
            type: 'email_failed',
            data: {
              id: emailItem.id,
              to: emailItem.to,
              subject: emailItem.subject,
              status: 'failed',
              error: error instanceof Error ? error.message : String(error)
            }
          });
        }
      }

      await db
        .update(emailQueue)
        .set({
          status,
          attempts: newRetryCount,
          errorMessage: error instanceof Error ? error.message : String(error),
          processedAt: status === 'failed' ? new Date() : null,
          updatedAt: new Date(),
          // Schedule retry in 5 minutes if not max retries reached
          scheduledAt: status === 'pending' ? new Date(Date.now() + 5 * 60 * 1000) : emailItem.scheduledAt
        })
        .where(eq(emailQueue.id, emailItem.id));

      // Log the failed email attempt
      await storage.createEmailLog({
        to: emailItem.to,
        cc: emailItem.cc,
        bcc: emailItem.bcc,
        subject: emailItem.subject,
        emailType: emailItem.emailType,
        entityId: emailItem.entityId,
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : String(error),
        sentBy: emailItem.createdBy,
        queueId: emailItem.id
      });

      // Create notification for email failed (only on final failure)
      if (status === 'failed' && emailItem.createdBy) {
        try {
          await notificationService.notifyEmailFailed(
            emailItem.createdBy,
            emailItem.emailType,
            emailItem.entityId || 0,
            emailItem.to,
            error instanceof Error ? error.message : String(error)
          );
        } catch (notifError) {
          console.error('Failed to create email failed notification:', notifError);
        }
      }
    }
  }

  // Start the queue processor with regular intervals for background email processing
  private startQueueProcessor() {
    // Process queue every 30 seconds for fast background email delivery
    setInterval(() => {
      this.processQueue();
    }, 30000);

    console.log('Email queue processor ENABLED - automatic background email processing every 30 seconds');
  }

  // Get queue statistics
  async getQueueStats() {
    try {
      // Get counts by status
      const pendingResult = await db
        .select({ count: emailQueue.id })
        .from(emailQueue)
        .where(eq(emailQueue.status, 'pending'));

      const processingResult = await db
        .select({ count: emailQueue.id })
        .from(emailQueue)
        .where(eq(emailQueue.status, 'processing'));

      const sentResult = await db
        .select({ count: emailQueue.id })
        .from(emailQueue)
        .where(eq(emailQueue.status, 'sent'));

      const failedResult = await db
        .select({ count: emailQueue.id })
        .from(emailQueue)
        .where(eq(emailQueue.status, 'failed'));

      // Get total processed emails for success rate calculation
      const totalProcessedResult = await db
        .select({ count: emailQueue.id })
        .from(emailQueue)
        .where(
          and(
            inArray(emailQueue.status, ['sent', 'failed']),
            sql`${emailQueue.processedAt} IS NOT NULL`
          )
        );

      // Calculate average processing time for sent emails
      const avgProcessingResult = await db
        .select({
          avgTime: sql<number>`AVG(EXTRACT(EPOCH FROM (processed_at - created_at)))`
        })
        .from(emailQueue)
        .where(
          and(
            eq(emailQueue.status, 'sent'),
            sql`${emailQueue.processedAt} IS NOT NULL`
          )
        );

      const pending = pendingResult[0]?.count || 0;
      const processing = processingResult[0]?.count || 0;
      const sent = sentResult[0]?.count || 0;
      const failed = failedResult[0]?.count || 0;
      const totalProcessed = totalProcessedResult[0]?.count || 0;
      const avgProcessingSeconds = avgProcessingResult[0]?.avgTime || 0;

      // Calculate success rate as percentage
      const successRate = totalProcessed > 0 ? Math.round((sent / totalProcessed) * 100) : 100;

      return {
        pending,
        processing,
        sent,
        failed,
        totalInQueue: pending + processing,
        successRate,
        avgProcessingTime: Math.round(avgProcessingSeconds)
      };
    } catch (error) {
      console.error('Error calculating queue stats:', error);
      return {
        pending: 0,
        processing: 0,
        sent: 0,
        failed: 0,
        totalInQueue: 0,
        successRate: 0,
        avgProcessingTime: 0
      };
    }
  }

  async retryEmail(queueId: number) {
    try {
      // Get the queue item
      const [queueItem] = await db.select()
        .from(emailQueue)
        .where(eq(emailQueue.id, queueId));

      if (!queueItem) {
        return { success: false, error: 'Queue item not found' };
      }

      if (queueItem.status === 'sent') {
        return { success: false, error: 'Email already sent' };
      }

      if (queueItem.attempts >= queueItem.maxRetries) {
        return { success: false, error: 'Maximum retry attempts reached' };
      }

      // Reset for retry
      await db.update(emailQueue)
        .set({
          status: 'pending',
          scheduledAt: new Date(),
          errorMessage: null
        })
        .where(eq(emailQueue.id, queueId));

      console.log(`Email ${queueId} scheduled for retry`);
      return { success: true };
    } catch (error) {
      console.error('Error retrying email:', error);
      return { success: false, error: String(error) };
    }
  }
}

// Create singleton instance
export const emailQueueService = new EmailQueueService();

// Legacy send email function that now uses the queue
export async function sendEmail(options: EmailOptions & {
  emailType?: string;
  entityId?: number;
  createdBy?: string;
}): Promise<{success: boolean, error?: any, queueId?: number}> {
  try {
    const queueId = await emailQueueService.queueEmail({
      ...options,
      emailType: options.emailType || 'general',
      entityId: options.entityId,
      createdBy: options.createdBy
    });

    return { success: true, queueId };
  } catch (error) {
    console.error("Failed to queue email:", error);
    return { success: false, error };
  }
}