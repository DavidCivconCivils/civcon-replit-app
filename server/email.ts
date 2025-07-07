// Email functionality is now handled by the background email queue service
import { emailQueueService } from './emailQueue';

export interface EmailOptions {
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

// Legacy send email function that now uses the queue system
export async function sendEmail(options: EmailOptions & { 
  emailType?: string;
  entityId?: number;
  createdBy?: string;
}): Promise<{success: boolean, error?: any, queueId?: number}> {
  try {
    console.log(`Attempting to send email to: ${options.to}${options.cc ? `, CC: ${options.cc}` : ''}, Subject: ${options.subject}`);
    
    const queueId = await emailQueueService.queueEmail({
      ...options,
      emailType: options.emailType || 'general',
      entityId: options.entityId,
      createdBy: options.createdBy
    });

    console.log(`Email queued successfully with ID: ${queueId}`);
    return { success: true, queueId };
  } catch (error) {
    console.error("Failed to queue email:", error);
    return { success: false, error };
  }
}