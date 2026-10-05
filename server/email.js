// Email functionality is now handled by the background email queue service
import { emailQueueService } from './emailQueue';
// Legacy send email function that now uses the queue system
export async function sendEmail(options) {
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
    }
    catch (error) {
        console.error("Failed to queue email:", error);
        return { success: false, error };
    }
}
