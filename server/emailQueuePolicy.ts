// Pure rules used by the email queue, kept free of database imports so they can be unit-tested.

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

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Conservative RFC-5322-ish email validation. Synchronous, no DNS lookup.
const EMAIL_REGEX = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;

export function isValidEmail(addr: string): boolean {
  if (!addr || typeof addr !== 'string') return false;
  const trimmed = addr.trim();
  if (trimmed.length === 0 || trimmed.length > 320) return false;
  return EMAIL_REGEX.test(trimmed);
}

/** Splits a comma-separated address list into the valid addresses (re-joined) and the rejected entries. */
export function sanitizeRecipientList(value: string | undefined | null): { valid: string; invalid: string[] } {
  if (!value) return { valid: '', invalid: [] };
  const parts = value.split(',').map(p => p.trim()).filter(p => p.length > 0);
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const p of parts) {
    if (isValidEmail(p)) valid.push(p);
    else invalid.push(p);
  }
  return { valid: valid.join(', '), invalid };
}

/** Recipient counts for log lines, so addresses are not written to the logs. */
export function describeRecipients(to?: string | null, cc?: string | null, bcc?: string | null): string {
  const n = (v?: string | null) => (v ? v.split(',').filter(p => p.trim()).length : 0);
  return `to=${n(to)} cc=${n(cc)} bcc=${n(bcc)}`;
}

/** Minutes to wait before retry 1, 2, 3, ...; the last value repeats. */
export const RETRY_BACKOFF_MINUTES = [1, 5, 15, 60] as const;

export function retryDelayMs(attempt: number): number {
  const index = Math.min(Math.max(attempt, 1), RETRY_BACKOFF_MINUTES.length) - 1;
  return RETRY_BACKOFF_MINUTES[index] * 60_000;
}

/** Status and next run time after the `retryCount`-th failed attempt. */
export function nextAttempt(retryCount: number, maxRetries: number, now: Date = new Date()):
  { status: 'pending' | 'failed'; scheduledAt: Date | null } {
  if (retryCount >= maxRetries) return { status: 'failed', scheduledAt: null };
  return { status: 'pending', scheduledAt: new Date(now.getTime() + retryDelayMs(retryCount)) };
}

/** Rows stuck in 'processing' longer than this (a crashed worker) go back to pending. */
export const STALE_PROCESSING_MS = 10 * 60_000;
/** Failed rows (and their stored attachments) are purged after this. */
export const FAILED_RETENTION_MS = 30 * 24 * 60 * 60_000;
/** Rows claimed per batch; the processor loops until nothing is due. */
export const CLAIM_BATCH_SIZE = 10;

/** Truncates a value to a varchar column's length so a long recipient list can't make the log insert fail. */
export function fitColumn(value: string | null | undefined, max: number): string | undefined {
  if (value === null || value === undefined) return undefined;
  return value.length > max ? value.slice(0, max - 1) + '…' : value;
}

export function withValidRecipients<T extends EmailOptions>(options: T, label: string): T | null {
  const toSan = sanitizeRecipientList(options.to);
  if (!toSan.valid) {
    console.warn(`${label} rejected - no valid 'to' recipient`);
    return null;
  }
  const ccSan = sanitizeRecipientList(options.cc);
  const bccSan = sanitizeRecipientList(options.bcc);
  const dropped = ccSan.invalid.length + bccSan.invalid.length;
  if (dropped) console.warn(`${label} - dropped ${dropped} invalid cc/bcc address(es)`);
  return { ...options, to: toSan.valid, cc: ccSan.valid || undefined, bcc: bccSan.valid || undefined };
}

/** Decodes the base64 attachments stored on a queue row; throws rather than sending without them. */
export function decodeAttachments(raw: unknown): { filename: string; content: Buffer }[] {
  if (!raw) return [];
  const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(list)) throw new Error('Stored attachments are not a list');
  return list.map((att: any) => ({
    filename: String(att.filename),
    content: Buffer.isBuffer(att.content) ? att.content : Buffer.from(String(att.content), 'base64'),
  }));
}
