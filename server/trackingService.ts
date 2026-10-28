import { db } from "./db";
import { emailTracking, emailLogs, InsertEmailTracking } from "@shared/schema";
import { eq, and, desc, count, gte, lte, ne, isNotNull, inArray } from "drizzle-orm";
import { currentCompanyId } from "./companyContext";

const companyEmailLogIds = () => db.select({ id: emailLogs.id }).from(emailLogs).where(eq(emailLogs.companyId, currentCompanyId()));
import * as crypto from "crypto";

interface TrackingEvent {
  trackingToken: string;
  eventType: 'opened';
  entityType: string;
  entityId: number;
  recipientEmail: string;
  userAgent?: string;
  ipAddress?: string;
  additionalData?: any;
}

interface TrackingStats {
  totalEmails: number;
  totalOpens: number;
  openRate: number;
  uniqueOpens: number;
}

interface EmailTrackingData {
  emailLogId: number;
  trackingToken: string;
  subject: string;
  recipientEmail: string;
  sentAt: Date;
  opens: Array<{
    timestamp: Date;
    recipientEmail: string;
    ipAddress?: string;
    userAgent?: string;
  }>;
}

export class TrackingService {
  
  /**
   * Generate a unique tracking token for an email
   */
  static generateTrackingToken(): string {
    return crypto.randomUUID();
  }

  /**
   * Create tracking pixel URL for an email
   */
  static createPixelUrl(baseUrl: string, trackingToken: string): string {
    return `${baseUrl}/api/track/pixel/${trackingToken}`;
  }


  /**
   * Log a tracking event (email open)
   */
  static async logTrackingEvent(event: TrackingEvent): Promise<void> {
    try {
      // Find the email log entry directly by trackingToken
      const [emailLog] = await db
        .select()
        .from(emailLogs)
        .where(eq(emailLogs.trackingToken, event.trackingToken))
        .limit(1);

      if (!emailLog) {
        console.error(`No email log found for tracking token: ${event.trackingToken}`);
        return;
      }

      // Insert the tracking event
      await db.insert(emailTracking).values({
        emailLogId: emailLog.id,
        trackingToken: event.trackingToken,
        eventType: event.eventType,
        entityType: event.entityType,
        entityId: event.entityId,
        recipientEmail: event.recipientEmail,
        userAgent: event.userAgent,
        ipAddress: event.ipAddress,
      });

      console.log(`Tracking event logged: ${event.eventType} for ${event.recipientEmail}`);

      // Broadcast real-time update if available
      const broadcast = (global as any).broadcast;
      if (broadcast) {
        broadcast({
          type: 'tracking_event',
          data: {
            eventType: event.eventType,
            recipientEmail: event.recipientEmail,
            entityType: event.entityType,
            entityId: event.entityId,
            timestamp: new Date().toISOString()
          }
        });
      }
    } catch (error) {
      console.error('Failed to log tracking event:', error);
      throw error;
    }
  }

  /**
   * Get tracking statistics for a specific entity (e.g., purchase order)
   */
  static async getEntityTrackingStats(
    entityType: string,
    entityId: number
  ): Promise<TrackingStats> {
    try {
      // Get all emails for this entity
      const emails = await db
        .select()
        .from(emailLogs)
        .where(and(
          eq(emailLogs.emailType, entityType),
          eq(emailLogs.entityId, entityId),
          eq(emailLogs.companyId, currentCompanyId())
        ));

      if (emails.length === 0) {
        return {
          totalEmails: 0,
          totalOpens: 0,
          openRate: 0,
          uniqueOpens: 0
        };
      }

      // Get tracking events for these emails
      const emailIds = emails.map(e => e.id);
      const trackingEvents = await db
        .select()
        .from(emailTracking)
        .where(and(
          eq(emailTracking.entityType, entityType),
          eq(emailTracking.entityId, entityId),
          inArray(emailTracking.emailLogId, emailIds)
        ));

      // Filter out fake events from tracking statistics
      const opens = trackingEvents.filter(e => 
        e.eventType === 'opened' && e.userAgent !== 'tracking-initialization'
      );

      // Calculate unique opens by recipient email
      const uniqueOpensSet = new Set(opens.map(e => e.recipientEmail));

      return {
        totalEmails: emails.length,
        totalOpens: opens.length,
        openRate: emails.length > 0 ? (uniqueOpensSet.size / emails.length) * 100 : 0,
        uniqueOpens: uniqueOpensSet.size
      };
    } catch (error) {
      console.error('Failed to get entity tracking stats:', error);
      throw error;
    }
  }

  /**
   * Get overall tracking statistics
   */
  static async getOverallTrackingStats(): Promise<TrackingStats> {
    try {
      const [emailCount] = await db
        .select({ count: count() })
        .from(emailLogs)
        .where(eq(emailLogs.companyId, currentCompanyId()));

      const [openCount] = await db
        .select({ count: count() })
        .from(emailTracking)
        .where(and(
          eq(emailTracking.eventType, 'opened'),
          ne(emailTracking.userAgent, 'tracking-initialization'), // Exclude fake initialization events
          inArray(emailTracking.emailLogId, companyEmailLogIds())
        ));

      // Get unique opens (excluding fake events)
      const uniqueOpens = await db
        .selectDistinct({ email: emailTracking.recipientEmail })
        .from(emailTracking)
        .where(and(
          eq(emailTracking.eventType, 'opened'),
          ne(emailTracking.userAgent, 'tracking-initialization'),
          inArray(emailTracking.emailLogId, companyEmailLogIds())
        ));

      const totalEmails = emailCount.count;
      const totalOpens = openCount.count;

      return {
        totalEmails,
        totalOpens,
        openRate: totalEmails > 0 ? (uniqueOpens.length / totalEmails) * 100 : 0,
        uniqueOpens: uniqueOpens.length
      };
    } catch (error) {
      console.error('Failed to get overall tracking stats:', error);
      throw error;
    }
  }

  /**
   * Get detailed tracking data for emails
   */
  static async getEmailTrackingData(limit: number = 50): Promise<EmailTrackingData[]> {
    try {
      // Get recent emails with their tracking events, properly handling null dates
      const emails = await db
        .select({
          id: emailLogs.id,
          subject: emailLogs.subject,
          to: emailLogs.to,
          sentAt: emailLogs.sentAt,
          entityType: emailLogs.emailType,
          entityId: emailLogs.entityId
        })
        .from(emailLogs)
        .where(and(isNotNull(emailLogs.sentAt), eq(emailLogs.companyId, currentCompanyId()))) // Filter out emails with null sentAt
        .orderBy(desc(emailLogs.sentAt))
        .limit(limit);

      const result: EmailTrackingData[] = [];

      for (const email of emails) {
        // Get tracking events for this email
        const trackingEvents = await db
          .select()
          .from(emailTracking)
          .where(eq(emailTracking.emailLogId, email.id))
          .orderBy(desc(emailTracking.timestamp));

        // Find the tracking token for this email (if any)
        const [firstEvent] = trackingEvents;
        const trackingToken = firstEvent?.trackingToken || 'unknown';

        const opens = trackingEvents
          .filter(e => e.eventType === 'opened')
          .map(e => ({
            timestamp: e.timestamp,
            recipientEmail: e.recipientEmail,
            ipAddress: e.ipAddress || undefined,
            userAgent: e.userAgent || undefined
          }));

        result.push({
          emailLogId: email.id,
          trackingToken,
          subject: email.subject,
          recipientEmail: email.to,
          sentAt: email.sentAt || new Date(),
          opens
        });
      }

      return result;
    } catch (error) {
      console.error('Failed to get email tracking data:', error);
      throw error;
    }
  }

  /**
   * Generate a 1x1 transparent pixel image buffer
   */
  static generatePixelBuffer(): Buffer {
    // 1x1 transparent PNG pixel
    const pixelPNG = Buffer.from([
      0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
      0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4,
      0x89, 0x00, 0x00, 0x00, 0x0B, 0x49, 0x44, 0x41,
      0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
      0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00,
      0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE,
      0x42, 0x60, 0x82
    ]);
    
    return pixelPNG;
  }

  /**
   * Embed tracking pixel in HTML email content
   */
  static embedTrackingPixel(htmlContent: string, pixelUrl: string): string {
    // Add tracking pixel at the end of the body
    const pixelHtml = `<img src="${pixelUrl}" width="1" height="1" style="display:block;border:0;outline:none;text-decoration:none;" alt="" />`;
    
    // Try to insert before closing body tag, otherwise append at the end
    if (htmlContent.includes('</body>')) {
      return htmlContent.replace('</body>', `${pixelHtml}</body>`);
    } else {
      return `${htmlContent}${pixelHtml}`;
    }
  }

}

export default TrackingService;