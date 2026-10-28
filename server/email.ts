// Email functionality is now handled by the background email queue service
import { emailQueueService } from './emailQueue';
import { describeRecipients, errorMessage, type EmailOptions } from './emailQueuePolicy';

export type { EmailOptions };

/**
 * Queues an email for background sending. Never throws: callers must check `success`
 * (false when there is no valid recipient or the queue insert failed).
 */
export async function sendEmail(options: EmailOptions & {
  emailType?: string;
  entityId?: number;
  createdBy?: string;
}): Promise<{ success: boolean; error?: string; queueId?: number }> {
  try {
    const queueId = await emailQueueService.queueEmail({
      ...options,
      emailType: options.emailType || 'general',
    });
    return { success: true, queueId };
  } catch (error) {
    console.error(`Failed to queue email (type=${options.emailType || 'general'}, ${describeRecipients(options.to, options.cc, options.bcc)}):`, errorMessage(error));
    return { success: false, error: errorMessage(error) };
  }
}
