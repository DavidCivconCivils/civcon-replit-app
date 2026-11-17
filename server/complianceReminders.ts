import { storage } from "./storage";
import { sendEmail } from "./email";
import { db } from "./db";
import { emailLogs, emailQueue } from "@shared/schema";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { daysBetween, londonToday } from "@shared/trainingImport";
import { getReportConfig, resolveReportRecipients } from "./reportSettings";
import { buildExpiredCardsEmail, type ExpiredCard, type MissingTraining } from "./trainingExpiryEmail";
import { missingRequiredTypes } from "@shared/expiry";
import { currentCompanyId } from "./companyContext";
import { getCurrentCompany } from "./companies";
import { escapeHtml } from "./htmlEscape";

// Date-only values arrive as YYYY-MM-DD strings; timestamps are read as their UK calendar date.
function isoDate(dateVal: string | Date): string {
  return dateVal instanceof Date ? londonToday(dateVal) : String(dateVal).slice(0, 10);
}

function daysUntil(dateVal: string | Date, today: string): number {
  return daysBetween(today, isoDate(dateVal));
}

function statusColour(days: number): string {
  if (days < 0) return "#dc2626";   // expired — red
  if (days <= 30) return "#ea580c"; // due soon — orange
  return "#d97706";                 // ≤60 days — amber
}

function statusLabel(days: number): string {
  if (days < 0) return "EXPIRED";
  if (days <= 30) return "DUE SOON";
  return "EXPIRING";
}

function formatDate(dateVal: string | Date): string {
  const [y, m, d] = isoDate(dateVal).split("-");
  return `${d}/${m}/${y}`;
}

const daysText = (days: number) => (days < 0 ? `${Math.abs(days)} days ago` : `${days} day${days !== 1 ? 's' : ''}`);

// UTC instant of midnight in London on `today` (London is UTC or UTC+1).
function startOfLondonDay(today: string): Date {
  const utcMidnight = new Date(`${today}T00:00:00Z`);
  const londonHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(utcMidnight));
  return new Date(utcMidnight.getTime() - londonHour * 3600000);
}

/** True when this company already has today's email of this type queued, being sent, or sent. */
export async function alreadySentToday(emailType: string, today: string): Promise<boolean> {
  const since = startOfLondonDay(today);
  const companyId = currentCompanyId();
  const [queued, sent] = await Promise.all([
    db.select({ id: emailQueue.id }).from(emailQueue)
      .where(and(
        eq(emailQueue.emailType, emailType),
        eq(emailQueue.companyId, companyId),
        inArray(emailQueue.status, ['pending', 'processing', 'sent']),
        gte(emailQueue.createdAt, since),
      )).limit(1),
    db.select({ id: emailLogs.id }).from(emailLogs)
      .where(and(
        eq(emailLogs.emailType, emailType),
        eq(emailLogs.companyId, companyId),
        eq(emailLogs.status, 'sent'),
        gte(emailLogs.sentAt, since),
      )).limit(1),
  ]);
  return queued.length > 0 || sent.length > 0;
}

/**
 * Runs `fn` while holding a Postgres advisory lock for this job and company, so
 * overlapping cron runs (or instances) can't both pass the duplicate check and send.
 * Returns null when another run holds the lock. The lock is transaction-scoped, so it
 * is released when fn finishes or throws, on the same pooled connection that took it.
 */
export async function withJobLock<T>(job: string, fn: () => Promise<T>): Promise<T | null> {
  const companyId = currentCompanyId();
  return db.transaction(async (tx) => {
    const result = await tx.execute(sql`SELECT pg_try_advisory_xact_lock(hashtext(${job}), ${companyId}) AS locked`);
    if (!(result.rows[0] as { locked?: boolean } | undefined)?.locked) return null;
    return fn();
  });
}

const COMPLIANCE_EMAIL_TYPE = 'compliance_reminder';
const cell = "padding:8px 12px;border:1px solid #e5e7eb;";
const headCell = "padding:10px 12px;border:1px solid #e5e7eb;text-align:left;";

export async function checkAndSendExpiryReminders(): Promise<{ emailsSent: number; docsFound: number }> {
  try {
    const result = await withJobLock(COMPLIANCE_EMAIL_TYPE, sendComplianceReport);
    if (result === null) console.log("[Compliance] Another run is already sending today's report — skipping.");
    return result ?? { emailsSent: 0, docsFound: 0 };
  } catch (error) {
    console.error("[Compliance] Error in checkAndSendExpiryReminders:", error);
    return { emailsSent: 0, docsFound: 0 };
  }
}

async function sendComplianceReport(): Promise<{ emailsSent: number; docsFound: number }> {
  console.log("[Compliance] Checking for expiring insurance documents, MOTs, and training certifications...");

  const today = londonToday();

  const config = await getReportConfig('compliance_report');
  if (!config.enabled) {
    console.log("[Compliance] Report is switched off in Settings — skipping.");
    return { emailsSent: 0, docsFound: 0 };
  }

  // Deduplication: skip if today's report is already queued or sent
  if (await alreadySentToday(COMPLIANCE_EMAIL_TYPE, today)) {
    console.log("[Compliance] Reminder already sent today — skipping.");
    return { emailsSent: 0, docsFound: 0 };
  }

  // Fetch all three data sources in parallel
  const [expiringDocs, allVehicles, allCertifications] = await Promise.all([
    storage.getExpiringDocuments(60),
    storage.getVehicles(),
    storage.getActiveEmployeeCertificationsForCalendar(),
  ]);

  // Fleet: every in-service vehicle (anything not inactive, so vehicles in maintenance still count),
  // with each MOT / tax / service / insurance date that is expired or within 60 days.
  const FLEET_DATES = [
    { key: 'motDate', label: 'MOT' },
    { key: 'taxDate', label: 'Road Tax' },
    { key: 'serviceDate', label: 'Service' },
    { key: 'insuranceDate', label: 'Insurance' },
  ] as const;
  const expiringMots: { vehicle: typeof allVehicles[number]; label: string; date: string }[] = [];
  for (const vehicle of allVehicles) {
    if (vehicle.status === 'inactive') continue;
    for (const f of FLEET_DATES) {
      const date = vehicle[f.key];
      if (date && daysUntil(date, today) <= 60) expiringMots.push({ vehicle, label: f.label, date });
    }
  }
  expiringMots.sort((a, b) => daysUntil(a.date, today) - daysUntil(b.date, today));

  // Filter certifications: has expiryDate, expiring within 60 days (or already expired)
  const expiringCerts = allCertifications.filter(c => {
    if (!c.expiryDate) return false;
    return daysUntil(c.expiryDate, today) <= 60;
  });

  const totalItems = expiringDocs.length + expiringMots.length + expiringCerts.length;

  if (totalItems === 0) {
    console.log("[Compliance] Nothing expiring within 60 days — no email sent.");
    return { emailsSent: 0, docsFound: 0 };
  }

  const userEmails = await resolveReportRecipients(config);

  if (userEmails.length === 0) {
    console.log("[Compliance] No recipients configured in Settings — nothing to send.");
    return { emailsSent: 0, docsFound: totalItems };
  }

  // ── Insurance docs section ──────────────────────────────────────────────
  let insuranceSection = '';
  if (expiringDocs.length > 0) {
    const rows = expiringDocs.map(doc => {
      const days = daysUntil(doc.expiryDate, today);
      const colour = statusColour(days);
      return `
        <tr>
          <td style="${cell}font-weight:600;">${escapeHtml(doc.name)}</td>
          <td style="${cell}">${escapeHtml(doc.type)}</td>
          <td style="${cell}">${escapeHtml(doc.policyNumber || "—")}</td>
          <td style="${cell}">${escapeHtml(doc.insurer || "—")}</td>
          <td style="${cell}">${formatDate(doc.expiryDate)}</td>
          <td style="${cell}color:${colour};font-weight:700;">${daysText(days)}</td>
        </tr>`;
    }).join('');
    insuranceSection = `
      <h3 style="color:#1e3a5f;margin:24px 0 8px;">Insurance Documents (${expiringDocs.length})</h3>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f3f4f6;">
            <th style="${headCell}">Document</th>
            <th style="${headCell}">Type</th>
            <th style="${headCell}">Policy No.</th>
            <th style="${headCell}">Insurer</th>
            <th style="${headCell}">Expiry Date</th>
            <th style="${headCell}">Days Remaining</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  // ── Fleet section (MOT, tax, service, insurance) ────────────────────────
  let motSection = '';
  if (expiringMots.length > 0) {
    const rows = expiringMots.map(({ vehicle: v, label, date }) => {
      const days = daysUntil(date, today);
      const colour = statusColour(days);
      const makeModel = [v.make, v.model].filter(Boolean).join(' ') || '—';
      return `
        <tr>
          <td style="${cell}font-weight:600;">${escapeHtml(v.registration || '—')}</td>
          <td style="${cell}">${escapeHtml(makeModel)}</td>
          <td style="${cell}">${label}</td>
          <td style="${cell}">${formatDate(date)}</td>
          <td style="${cell}color:${colour};font-weight:700;">${daysText(days)}</td>
          <td style="${cell}color:${colour};font-weight:700;">${statusLabel(days)}</td>
        </tr>`;
    }).join('');
    motSection = `
      <h3 style="color:#1e3a5f;margin:24px 0 8px;">Fleet (${expiringMots.length})</h3>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f3f4f6;">
            <th style="${headCell}">Registration</th>
            <th style="${headCell}">Make / Model</th>
            <th style="${headCell}">Item</th>
            <th style="${headCell}">Expiry</th>
            <th style="${headCell}">Days Remaining</th>
            <th style="${headCell}">Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  // ── Training certifications section ─────────────────────────────────────
  let trainingSection = '';
  if (expiringCerts.length > 0) {
    const rows = expiringCerts.map(c => {
      const days = daysUntil(c.expiryDate!, today);
      const colour = statusColour(days);
      const employeeName = [c.employee?.firstName, c.employee?.lastName].filter(Boolean).join(' ') || '—';
      const certName = c.certificationType?.name || '—';
      return `
        <tr>
          <td style="${cell}font-weight:600;">${escapeHtml(employeeName)}</td>
          <td style="${cell}">${escapeHtml(certName)}</td>
          <td style="${cell}">${formatDate(c.expiryDate!)}</td>
          <td style="${cell}color:${colour};font-weight:700;">${daysText(days)}</td>
          <td style="${cell}color:${colour};font-weight:700;">${statusLabel(days)}</td>
        </tr>`;
    }).join('');
    trainingSection = `
      <h3 style="color:#1e3a5f;margin:24px 0 8px;">Training Certifications (${expiringCerts.length})</h3>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f3f4f6;">
            <th style="${headCell}">Employee</th>
            <th style="${headCell}">Certification</th>
            <th style="${headCell}">Expiry Date</th>
            <th style="${headCell}">Days Remaining</th>
            <th style="${headCell}">Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  // ── Subject line ─────────────────────────────────────────────────────────
  const subjectParts: string[] = [];
  if (expiringDocs.length > 0) subjectParts.push(`${expiringDocs.length} insurance doc${expiringDocs.length !== 1 ? 's' : ''}`);
  if (expiringMots.length > 0) subjectParts.push(`${expiringMots.length} fleet item${expiringMots.length !== 1 ? 's' : ''}`);
  if (expiringCerts.length > 0) subjectParts.push(`${expiringCerts.length} training cert${expiringCerts.length !== 1 ? 's' : ''}`);
  const companyName = (await getCurrentCompany())?.name?.trim() || null;
  const subject = `Daily Compliance Report${companyName ? ` (${companyName})` : ''}: ${subjectParts.join(', ')} expiring soon`;

  // ── HTML email ───────────────────────────────────────────────────────────
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:800px;margin:0 auto;">
      <div style="background:#1e3a5f;padding:20px;border-radius:8px 8px 0 0;">
        <h2 style="color:white;margin:0;">Daily Compliance Report</h2>
        <p style="color:#93c5fd;margin:4px 0 0;">Items expiring within the next 60 days</p>
      </div>
      <div style="padding:24px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;">
        <p>The following items require attention. Please arrange renewals to maintain compliance.</p>
        ${insuranceSection}
        ${motSection}
        ${trainingSection}
        <p style="margin-top:28px;color:#6b7280;font-size:14px;">This is an automated reminder from the ${companyName ? `${escapeHtml(companyName)} ` : ''}Procurement Portal.</p>
      </div>
    </div>`;

  // ── Plain-text fallback ──────────────────────────────────────────────────
  const textLines: string[] = [];
  if (expiringDocs.length > 0) {
    textLines.push('INSURANCE DOCUMENTS:');
    expiringDocs.forEach(doc => {
      const days = daysUntil(doc.expiryDate, today);
      textLines.push(`  ${doc.name} (${doc.type}) — expires ${formatDate(doc.expiryDate)} (${daysText(days)})`);
    });
  }
  if (expiringMots.length > 0) {
    textLines.push('\nFLEET:');
    expiringMots.forEach(({ vehicle: v, label, date }) => {
      const days = daysUntil(date, today);
      const makeModel = [v.make, v.model].filter(Boolean).join(' ') || 'Unknown';
      textLines.push(`  ${v.registration || 'Unknown'} (${makeModel}) — ${label} expires ${formatDate(date)} (${daysText(days)})`);
    });
  }
  if (expiringCerts.length > 0) {
    textLines.push('\nTRAINING CERTIFICATIONS:');
    expiringCerts.forEach(c => {
      const days = daysUntil(c.expiryDate!, today);
      const name = [c.employee?.firstName, c.employee?.lastName].filter(Boolean).join(' ') || 'Unknown';
      textLines.push(`  ${name} — ${c.certificationType?.name || 'Unknown cert'} expires ${formatDate(c.expiryDate!)} (${daysText(days)})`);
    });
  }
  const plainText = `Daily Compliance Report — items expiring within 60 days:\n\n${textLines.join('\n')}`;

  let successCount = 0;
  for (const email of userEmails) {
    const result = await sendEmail({
      to: email,
      subject,
      text: plainText,
      html,
      emailType: COMPLIANCE_EMAIL_TYPE,
    });
    if (result.success) {
      successCount++;
    } else {
      console.error(`[Compliance] Failed to queue a reminder: ${result.error}`);
    }
  }

  console.log(`[Compliance] Reminder sent to ${successCount}/${userEmails.length} users — ${expiringDocs.length} insurance docs, ${expiringMots.length} fleet items, ${expiringCerts.length} training certs.`);
  return { emailsSent: successCount, docsFound: totalItems };
}

const EXPIRED_CARDS_EMAIL_TYPE = 'training_expiry_alert';

type ExpiredCardAlertResult = { emailsSent: number; operatives: number; expiredCards: number; recipients: number };

/**
 * Daily alert listing every operative with an expired card or ticket, sent to
 * the recipients configured in Settings (default: project, contracts and site managers).
 * Only active employees are included: setting someone to Inactive (they've
 * left the business) stops them being reported.
 */
export async function sendExpiredCardAlerts(): Promise<ExpiredCardAlertResult> {
  const none = { emailsSent: 0, operatives: 0, expiredCards: 0, recipients: 0 };
  try {
    const result = await withJobLock(EXPIRED_CARDS_EMAIL_TYPE, () => sendExpiredCardAlertsLocked(none));
    if (result === null) console.log("[Expired cards] Another run is already sending today's alert — skipping.");
    return result ?? none;
  } catch (error) {
    console.error("[Expired cards] Error in sendExpiredCardAlerts:", error);
    return none;
  }
}

async function sendExpiredCardAlertsLocked(none: ExpiredCardAlertResult): Promise<ExpiredCardAlertResult> {
  const config = await getReportConfig('expired_cards_alert');
  if (!config.enabled) {
    console.log("[Expired cards] Alert is switched off in Settings — skipping.");
    return none;
  }

  const today = londonToday();

  // Once a day, even if the cron fires more than once.
  if (await alreadySentToday(EXPIRED_CARDS_EMAIL_TYPE, today)) {
    console.log("[Expired cards] Alert already sent today — skipping.");
    return none;
  }

  const [certifications, employees, certTypes] = await Promise.all([
    storage.getActiveEmployeeCertificationsForCalendar(),
    storage.getEmployees(),
    storage.getCertificationTypes(),
  ]);

  const roles = new Map(employees.map(e => [e.id, e.role]));
  const seen = new Set<string>();
  const expiredCards: ExpiredCard[] = [];
  for (const c of certifications) {
    if (!c.employee || !c.expiryDate || c.expiryDate >= today) continue;
    // Duplicate rows with the same latest expiry should only be listed once.
    const key = `${c.employeeId}:${c.certificationTypeId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    expiredCards.push({
      employeeId: c.employeeId,
      employeeName: `${c.employee.firstName} ${c.employee.lastName}`.trim(),
      jobRole: roles.get(c.employeeId) ?? null,
      phone: c.employee.phone,
      certificationName: c.certificationType?.name || "Certification",
      cardNumber: c.certificateNumber,
      expiryDate: c.expiryDate,
    });
  }

  // Active operatives with no record at all of a certification type marked as required.
  const missing: MissingTraining[] = [];
  for (const emp of employees) {
    if (emp.status !== 'active') continue;
    const held = certifications.filter(c => c.employeeId === emp.id);
    const gaps = missingRequiredTypes(held, certTypes);
    if (gaps.length === 0) continue;
    missing.push({
      employeeId: emp.id,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      jobRole: emp.role ?? null,
      phone: emp.phone ?? null,
      certificationNames: gaps.map(t => t.name),
    });
  }

  const email = buildExpiredCardsEmail(expiredCards, today, (await getCurrentCompany())?.name, missing);
  if (!email) {
    console.log("[Expired cards] No active operatives with expired or missing required cards — no email sent.");
    return none;
  }

  const recipients = await resolveReportRecipients(config);
  if (recipients.length === 0) {
    console.log("[Expired cards] No recipients configured in Settings — nothing to send.");
    return { ...none, operatives: email.operativeCount, expiredCards: email.cardCount };
  }

  let emailsSent = 0;
  for (const to of recipients) {
    const result = await sendEmail({ to, subject: email.subject, text: email.text, html: email.html, emailType: EXPIRED_CARDS_EMAIL_TYPE });
    if (result.success) emailsSent++;
    else console.error(`[Expired cards] Failed to queue an alert: ${result.error}`);
  }

  console.log(`[Expired cards] Alert sent to ${emailsSent}/${recipients.length} recipients — ${email.operativeCount} operatives, ${email.cardCount} expired cards.`);
  return { emailsSent, operatives: email.operativeCount, expiredCards: email.cardCount, recipients: recipients.length };
}

// In-process scheduling removed — trigger via POST /api/internal/cron/compliance-reminders
// from an external daily cron (cron-job.org / GitHub Actions / Replit Scheduled Deployment).
