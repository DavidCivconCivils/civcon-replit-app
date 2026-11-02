import { db } from "./db";
import { emailQueue, emailLogs, type EmailQueue } from "@shared/schema";
import { eq, and, lte, lt, gte, inArray, count, min } from "drizzle-orm";
import nodemailer, { type Transporter, type SendMailOptions } from 'nodemailer';
import { notificationService } from "./notificationService";
import { currentCompanyId, maybeCompanyId, runWithCompany } from "./companyContext";
import { getTrackingBaseUrl } from "./appUrl";
import {
  CLAIM_BATCH_SIZE,
  FAILED_RETENTION_MS,
  STALE_PROCESSING_MS,
  decodeAttachments,
  describeRecipients,
  errorMessage,
  fitColumn,
  nextAttempt,
  withValidRecipients,
  type EmailOptions,
} from "./emailQueuePolicy";

export { isValidEmail } from "./emailQueuePolicy";

type EmailLogEntry = {
  to: string; cc?: string; bcc?: string; subject: string; emailType: string; entityId?: number;
  userId?: string; sentBy?: string; status: 'sent' | 'failed'; messageId?: string; errorMessage?: string;
  trackingToken?: string; text?: string; html?: string;
};

type SendOptions = EmailOptions & { emailType: string; entityId?: number; createdBy?: string };

const HOUSEKEEPING_INTERVAL_MS = 5 * 60_000;
const MAX_WAKE_DELAY_MS = 60 * 60_000;

function broadcast(data: unknown) {
  try {
    (global as any).broadcast?.(data);
  } catch (error) {
    console.error('Email broadcast failed:', errorMessage(error));
  }
}

async function addTrackingPixel(html: string): Promise<{ html: string; trackingToken: string }> {
  const TrackingService = (await import('./trackingService')).default;
  const trackingToken = TrackingService.generateTrackingToken();
  if (!html) return { html, trackingToken };
  const pixelUrl = TrackingService.createPixelUrl(getTrackingBaseUrl(), trackingToken);
  return { html: TrackingService.embedTrackingPixel(html, pixelUrl), trackingToken };
}

// Background email processing service. Rows are claimed atomically (FOR UPDATE SKIP LOCKED),
// so several app instances can share one queue without sending an email twice.
class EmailQueueService {
  private transporter: Transporter | null = null;
  private configError: string | null = null;
  private isProcessing = false;
  private rerunRequested = false;
  private wakeTimer: NodeJS.Timeout | null = null;
  private lastHousekeeping = 0;
  // Sent, but the queue row could not be marked: never send these again in this process.
  private sentButUnmarked = new Map<number, string | undefined>();

  constructor() {
    this.initializeTransporter();
  }

  // Called once the schema is ready at boot: picks up anything left from before a
  // restart (pending rows, due retries).
  start() {
    setImmediate(() => this.processQueue());
  }

  private initializeTransporter() {
    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;
    const smtpHost = process.env.EMAIL_HOST;
    const smtpPort = parseInt(process.env.EMAIL_PORT || '587');

    if (!emailUser || !emailPass || !smtpHost) {
      this.configError = 'Email is not configured (EMAIL_USER, EMAIL_PASS and EMAIL_HOST are required)';
      console.warn(`${this.configError} — emails will be marked as failed until it is set.`);
      return;
    }

    console.log(`Email configuration: Host=${smtpHost}, Port=${smtpPort}`);
    this.transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: false, // Use STARTTLS
      requireTLS: true,
      auth: { user: emailUser, pass: emailPass },
      tls: { rejectUnauthorized: true },
    });
  }

  private async deliver(mail: Omit<SendMailOptions, 'from'>): Promise<string | undefined> {
    if (!this.transporter) throw new Error(this.configError ?? 'Email is not configured');
    const result = await this.transporter.sendMail({ ...(await this.senderFor(maybeCompanyId())), ...mail });
    return result.messageId;
  }

  // Who an email is from. A company with its own sender mailbox (usually a shared mailbox the
  // signed-in EMAIL_USER has "Send As" permission on) sends from it, and replies go back to it;
  // otherwise the default EMAIL_FROM is used.
  private async senderFor(companyId: number | undefined): Promise<{ from?: string | { name: string; address: string }; replyTo?: string }> {
    const fallback = { from: process.env.EMAIL_FROM || process.env.EMAIL_USER };
    if (!companyId) return fallback;
    const { getCompany } = await import('./companies'); // lazy: companies imports modules that import this one
    const company = await getCompany(companyId);
    if (!company?.senderEmail) return fallback;
    const address = company.senderEmail;
    return { from: { name: company.senderName || company.name, address }, replyTo: address };
  }

  /** Sends a test email from a company's sender mailbox straight away (no queue, no tracking). */
  async sendSenderTest(companyId: number, to: string): Promise<{ success: boolean; from?: string; usesDefault?: boolean; error?: string }> {
    if (!this.transporter) return { success: false, error: this.configError ?? 'Email is not configured' };
    const sender = await this.senderFor(companyId);
    const usesDefault = typeof sender.from !== 'object';
    const from = typeof sender.from === 'object' ? `${sender.from.name} <${sender.from.address}>` : sender.from;
    try {
      await this.transporter.sendMail({
        ...sender,
        to,
        subject: 'Test email from the procurement app',
        text: `This is a test. If you can read it, emails for this company will be sent from ${from} and replies will go back to it.`,
      });
      return { success: true, from, usesDefault };
    } catch (error) {
      return { success: false, from, usesDefault, error: errorMessage(error) };
    }
  }

  // Send email immediately without queuing
  async sendEmailImmediately(input: SendOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const options = withValidRecipients(input, 'Immediate email');
    if (!options) return { success: false, error: 'No valid recipient address' };

    let html = options.html;
    let trackingToken: string | undefined;
    let messageId: string | undefined;
    try {
      ({ html, trackingToken } = await addTrackingPixel(options.html));
      messageId = await this.deliver({
        to: options.to,
        cc: options.cc,
        bcc: options.bcc,
        subject: options.subject,
        text: options.text,
        html,
        attachments: options.attachments?.map(att => ({ filename: att.filename, content: att.content })),
      });
    } catch (error) {
      console.error(`Immediate email failed (type=${options.emailType}, entity=${options.entityId ?? '-'}):`, errorMessage(error));
      await this.logEmail({ ...options, userId: options.createdBy, status: 'failed', errorMessage: errorMessage(error) });
      return { success: false, error: errorMessage(error) };
    }

    // The email has gone; nothing below may turn this into a failure.
    console.log(`Immediate email sent (type=${options.emailType}, entity=${options.entityId ?? '-'}, ${describeRecipients(options.to, options.cc, options.bcc)})`);
    await this.logEmail({ ...options, userId: options.createdBy, status: 'sent', messageId, trackingToken, html });
    broadcast({
      type: 'email_sent_immediate',
      data: { emailType: options.emailType, entityId: options.entityId, status: 'sent', timestamp: new Date().toISOString() },
    });
    return { success: true, messageId };
  }

  // Add email to queue for background processing
  async queueEmail(input: SendOptions): Promise<number> {
    const options = withValidRecipients(input, 'Queued email');
    if (!options) throw new Error('No valid recipient address');

    const { html, trackingToken } = await addTrackingPixel(options.html);
    const attachments = options.attachments?.map(att => ({
      filename: att.filename,
      content: Buffer.isBuffer(att.content) ? att.content.toString('base64') : att.content,
    }));

    const [queueItem] = await db
      .insert(emailQueue)
      .values({
        to: options.to,
        cc: options.cc,
        bcc: options.bcc,
        subject: options.subject,
        text: options.text,
        html,
        attachments: attachments ? JSON.stringify(attachments) : null,
        emailType: options.emailType,
        entityId: options.entityId,
        createdBy: options.createdBy,
        companyId: maybeCompanyId() ?? null, // Remembered so the background sender logs it under the right company
        status: 'pending',
        trackingToken,
      })
      .returning();

    console.log(`Email queued id=${queueItem.id} type=${options.emailType} ${describeRecipients(options.to, options.cc, options.bcc)}`);
    broadcast({ type: 'email_queued', data: { id: queueItem.id, emailType: options.emailType, status: 'pending' } });
    setImmediate(() => this.processQueue());
    return queueItem.id;
  }

  // Writes an email_logs row. Never throws: a logging failure must not change whether an email counts as sent.
  private async logEmail(data: EmailLogEntry): Promise<number | null> {
    try {
      const [emailLog] = await db.insert(emailLogs).values({
        companyId: maybeCompanyId() ?? null,
        to: fitColumn(data.to, 255)!,
        cc: fitColumn(data.cc, 500),
        bcc: fitColumn(data.bcc, 500),
        subject: fitColumn(data.subject, 500)!,
        emailType: fitColumn(data.emailType, 50)!,
        entityId: data.entityId,
        userId: data.userId,
        sentBy: data.sentBy,
        status: data.status,
        messageId: fitColumn(data.messageId, 255),
        errorMessage: data.errorMessage,
        trackingToken: data.trackingToken,
        text: data.text,
        html: data.html,
        sentAt: data.status === 'sent' ? new Date() : null,
      }).returning({ id: emailLogs.id });
      return emailLog.id;
    } catch (error) {
      console.error(`Failed to write ${data.status} email log (type=${data.emailType}):`, errorMessage(error));
      return null;
    }
  }

  // Process due emails until none are left. Safe to call at any time; overlapping calls coalesce.
  async processQueue(): Promise<void> {
    if (this.isProcessing) {
      this.rerunRequested = true;
      return;
    }
    this.isProcessing = true;
    try {
      await this.housekeeping();
      do {
        this.rerunRequested = false;
        for (let batch = await this.claimBatch(); batch.length > 0; batch = await this.claimBatch()) {
          for (const item of batch) await this.inCompany(item, () => this.processEmailItem(item));
        }
      } while (this.rerunRequested);
    } catch (error) {
      console.error('Error processing email queue:', errorMessage(error));
    } finally {
      this.isProcessing = false;
    }
    if (this.rerunRequested) {
      this.rerunRequested = false;
      setImmediate(() => this.processQueue());
    } else {
      await this.scheduleWake();
    }
  }

  // Each email is handled in its own company's context (the queue holds every company's mail).
  private inCompany(item: EmailQueue, fn: () => Promise<void>): Promise<void> {
    return item.companyId ? runWithCompany(item.companyId, fn) : fn();
  }

  // Marks up to CLAIM_BATCH_SIZE due rows as 'processing' and returns them; rows locked by another instance are skipped.
  private async claimBatch(): Promise<EmailQueue[]> {
    const now = new Date();
    const due = db
      .select({ id: emailQueue.id })
      .from(emailQueue)
      .where(and(eq(emailQueue.status, 'pending'), lte(emailQueue.scheduledAt, now)))
      .orderBy(emailQueue.scheduledAt, emailQueue.id)
      .limit(CLAIM_BATCH_SIZE)
      .for('update', { skipLocked: true });
    return db
      .update(emailQueue)
      .set({ status: 'processing', updatedAt: now })
      .where(and(inArray(emailQueue.id, due), eq(emailQueue.status, 'pending')))
      .returning();
  }

  // Wakes the processor when the next retry is due (retry times live in the DB, so a restart loses nothing).
  private async scheduleWake() {
    try {
      const [row] = await db.select({ next: min(emailQueue.scheduledAt) }).from(emailQueue).where(eq(emailQueue.status, 'pending'));
      if (this.wakeTimer) clearTimeout(this.wakeTimer);
      this.wakeTimer = null;
      if (!row?.next) return;
      const delay = Math.min(Math.max(new Date(row.next).getTime() - Date.now(), 1000), MAX_WAKE_DELAY_MS);
      this.wakeTimer = setTimeout(() => {
        this.wakeTimer = null;
        this.processQueue();
      }, delay);
      this.wakeTimer.unref?.();
    } catch (error) {
      console.error('Failed to schedule email queue wake-up:', errorMessage(error));
    }
  }

  private async housekeeping() {
    if (Date.now() - this.lastHousekeeping < HOUSEKEEPING_INTERVAL_MS) return;
    this.lastHousekeeping = Date.now();
    try {
      // Rows this process already sent must not go out again: finish their bookkeeping before recovering stale rows.
      for (const [id, messageId] of Array.from(this.sentButUnmarked)) {
        const [row] = await db.select().from(emailQueue).where(eq(emailQueue.id, id));
        if (row) await this.inCompany(row, () => this.recordSuccess(row, messageId));
        else this.sentButUnmarked.delete(id);
      }
      const recovered = await db
        .update(emailQueue)
        .set({ status: 'pending', updatedAt: new Date() })
        .where(and(eq(emailQueue.status, 'processing'), lt(emailQueue.updatedAt, new Date(Date.now() - STALE_PROCESSING_MS))))
        .returning({ id: emailQueue.id });
      if (recovered.length) console.warn(`Email queue: recovered ${recovered.length} row(s) stuck in processing`);
      await this.cleanupSentEmails();
      await this.purgeOldFailedEmails();
    } catch (error) {
      console.error('Email queue housekeeping failed:', errorMessage(error));
    }
  }

  // Removes queue rows by id after detaching any email log that still points at them.
  private async deleteQueueRows(ids: number[]) {
    if (ids.length === 0) return;
    await db.update(emailLogs).set({ queueId: null }).where(inArray(emailLogs.queueId, ids));
    await db.delete(emailQueue).where(inArray(emailQueue.id, ids));
  }

  // Clean up emails that are marked as 'sent' but still in the queue
  private async cleanupSentEmails(): Promise<number> {
    try {
      const sent = await db.select({ id: emailQueue.id }).from(emailQueue).where(eq(emailQueue.status, 'sent'));
      const ids = sent.map(r => r.id);
      await this.deleteQueueRows(ids);
      ids.forEach(id => this.sentButUnmarked.delete(id));
      if (ids.length) console.log(`Cleaned up ${ids.length} sent emails from queue`);
      return ids.length;
    } catch (error) {
      console.error('Error cleaning up sent emails:', errorMessage(error));
      return 0;
    }
  }

  // Failed rows keep their base64 attachments for manual retry; drop them after the retention period.
  private async purgeOldFailedEmails() {
    const old = await db
      .select({ id: emailQueue.id })
      .from(emailQueue)
      .where(and(eq(emailQueue.status, 'failed'), lt(emailQueue.updatedAt, new Date(Date.now() - FAILED_RETENTION_MS))));
    await this.deleteQueueRows(old.map(r => r.id));
    if (old.length) console.log(`Purged ${old.length} failed emails older than 30 days from queue`);
  }

  // Public method for manual cleanup
  async cleanupSentEmailsManually(): Promise<{ cleaned: number }> {
    return { cleaned: await this.cleanupSentEmails() };
  }

  private async processEmailItem(item: EmailQueue) {
    if (this.sentButUnmarked.has(item.id)) {
      await this.recordSuccess(item, this.sentButUnmarked.get(item.id));
      return;
    }

    let messageId: string | undefined;
    try {
      messageId = await this.deliver({
        to: item.to,
        cc: item.cc ?? undefined,
        bcc: item.bcc ?? undefined,
        subject: item.subject,
        text: item.text,
        html: item.html,
        attachments: decodeAttachments(item.attachments),
      });
    } catch (error) {
      await this.handleSendFailure(item, error);
      return;
    }
    console.log(`Email id=${item.id} sent (type=${item.emailType ?? '-'})`);
    await this.recordSuccess(item, messageId);
  }

  // Bookkeeping after a successful send. Each step is isolated so none of them can cause a resend.
  private async recordSuccess(item: EmailQueue, messageId: string | undefined) {
    try {
      await db.update(emailQueue)
        .set({ status: 'sent', sentAt: new Date(), processedAt: new Date(), lastError: null, updatedAt: new Date() })
        .where(eq(emailQueue.id, item.id));
      this.sentButUnmarked.delete(item.id);
    } catch (error) {
      this.sentButUnmarked.set(item.id, messageId);
      console.error(`Email id=${item.id} was sent but could not be marked as sent:`, errorMessage(error));
      return;
    }

    await this.logEmail({
      ...this.logFields(item),
      status: 'sent',
      messageId,
      trackingToken: item.trackingToken ?? undefined,
      text: item.text,
      html: item.html,
    });

    try {
      await this.deleteQueueRows([item.id]);
    } catch (error) {
      // Left as 'sent'; housekeeping removes it later.
      console.error(`Email id=${item.id} sent; queue row cleanup deferred:`, errorMessage(error));
    }

    broadcast({ type: 'email_sent', data: { id: item.id, emailType: item.emailType, status: 'sent' } });
  }

  private logFields(item: EmailQueue) {
    return {
      to: item.to,
      cc: item.cc ?? undefined,
      bcc: item.bcc ?? undefined,
      subject: item.subject,
      emailType: item.emailType ?? 'general',
      entityId: item.entityId ?? undefined,
      sentBy: item.createdBy ?? undefined,
    };
  }

  private async handleSendFailure(item: EmailQueue, error: unknown) {
    const message = errorMessage(error);
    const retryCount = (item.retryCount ?? 0) + 1;
    const { status, scheduledAt } = nextAttempt(retryCount, item.maxRetries ?? 3);
    console.error(`Email id=${item.id} failed (attempt ${retryCount}/${item.maxRetries ?? 3}): ${message}`);

    try {
      await db
        .update(emailQueue)
        .set({
          status,
          retryCount,
          lastError: message,
          processedAt: status === 'failed' ? new Date() : null,
          updatedAt: new Date(),
          ...(scheduledAt ? { scheduledAt } : {}),
        })
        .where(eq(emailQueue.id, item.id));
    } catch (dbError) {
      // The row stays 'processing'; housekeeping returns it to pending after the stale timeout.
      console.error(`Could not record failure for email id=${item.id}:`, errorMessage(dbError));
    }

    // Failure logs never reference the queue row, so deleting the row later can't hit the FK.
    await this.logEmail({ ...this.logFields(item), status: 'failed', errorMessage: message });

    if (status !== 'failed') return;
    broadcast({ type: 'email_failed', data: { id: item.id, emailType: item.emailType, status: 'failed', error: message } });
    if (item.createdBy) {
      try {
        await notificationService.notifyEmailFailed(item.createdBy, item.emailType ?? 'email', item.entityId || 0, item.to, message);
      } catch (notifError) {
        console.error('Failed to create email failed notification:', errorMessage(notifError));
      }
    }
  }

  // Queue statistics for the current company. Sent emails leave the queue, so they are counted from email_logs.
  async getQueueStats() {
    try {
      const companyId = currentCompanyId();
      const since = new Date(Date.now() - FAILED_RETENTION_MS);
      const byStatus = await db
        .select({ status: emailQueue.status, count: count() })
        .from(emailQueue)
        .where(eq(emailQueue.companyId, companyId))
        .groupBy(emailQueue.status);
      const [sentRow] = await db
        .select({ count: count() })
        .from(emailLogs)
        .where(and(eq(emailLogs.companyId, companyId), eq(emailLogs.status, 'sent'), gte(emailLogs.sentAt, since)));

      const of = (status: string) => byStatus.find(r => r.status === status)?.count ?? 0;
      const [pending, processing, failed, sent] = [of('pending'), of('processing'), of('failed'), sentRow?.count ?? 0];
      const finished = sent + failed;
      const successRate = finished > 0 ? Math.round((sent / finished) * 100) : 100;
      return { pending, processing, sent, failed, totalInQueue: pending + processing, successRate, windowDays: 30 };
    } catch (error) {
      console.error('Error calculating queue stats:', errorMessage(error));
      return { pending: 0, processing: 0, sent: 0, failed: 0, totalInQueue: 0, successRate: 0, windowDays: 30 };
    }
  }

  // Manual retry: gives the email a fresh set of attempts and processes it now.
  async retryEmail(queueId: number) {
    try {
      const [queueItem] = await db.select({ status: emailQueue.status })
        .from(emailQueue)
        .where(and(eq(emailQueue.id, queueId), eq(emailQueue.companyId, currentCompanyId())));

      if (!queueItem) return { success: false, error: 'Queue item not found' };
      if (queueItem.status !== 'pending' && queueItem.status !== 'failed') {
        return { success: false, error: queueItem.status === 'sent' ? 'Email already sent' : 'Email is being sent right now' };
      }

      await db.update(emailQueue)
        .set({ status: 'pending', retryCount: 0, scheduledAt: new Date(), lastError: null, processedAt: null, updatedAt: new Date() })
        .where(and(eq(emailQueue.id, queueId), inArray(emailQueue.status, ['pending', 'failed'])));

      console.log(`Email ${queueId} scheduled for retry`);
      setImmediate(() => this.processQueue());
      return { success: true };
    } catch (error) {
      console.error('Error retrying email:', errorMessage(error));
      return { success: false, error: 'Could not schedule the retry' };
    }
  }
}

// Create singleton instance
export const emailQueueService = new EmailQueueService();
