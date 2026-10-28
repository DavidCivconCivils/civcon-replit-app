import { storage } from "./storage";
import { sendEmail } from "./email";
import { db } from "./db";
import { emailLogs, emailQueue } from "@shared/schema";
import { and, eq, gte } from "drizzle-orm";
import { format } from "date-fns";
import { getReportConfig, resolveReportRecipients } from "./reportSettings";
import { buildExpiredCardsEmail, type ExpiredCard } from "./trainingExpiryEmail";
import { currentCompanyId } from "./companyContext";
import { getCurrentCompany } from "./companies";

function daysUntil(dateVal: string | Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = dateVal instanceof Date
    ? dateVal
    : new Date(typeof dateVal === 'string' && !dateVal.includes('T') ? dateVal + 'T00:00:00' : dateVal);
  return Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function statusColour(days: number): string {
  if (days < 0) return "#dc2626";   // expired — red
  if (days <= 30) return "#d97706"; // due soon — orange
  return "#d97706";                 // ≤60 days — amber
}

function statusLabel(days: number): string {
  if (days < 0) return "EXPIRED";
  if (days <= 30) return "DUE SOON";
  return "EXPIRING";
}

function formatDate(dateVal: string | Date): string {
  const d = dateVal instanceof Date
    ? dateVal
    : new Date(typeof dateVal === 'string' && !dateVal.includes('T') ? dateVal + 'T00:00:00' : dateVal);
  return d.toLocaleDateString("en-GB");
}

export async function checkAndSendExpiryReminders(): Promise<{ emailsSent: number; docsFound: number }> {
  try {
    console.log("[Compliance] Checking for expiring insurance documents, MOTs, and training certifications...");

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const config = await getReportConfig('compliance_report');
    if (!config.enabled) {
      console.log("[Compliance] Report is switched off in Settings — skipping.");
      return { emailsSent: 0, docsFound: 0 };
    }

    // Deduplication: skip if a compliance_reminder was already sent today
    const alreadySent = await db
      .select({ id: emailLogs.id })
      .from(emailLogs)
      .where(and(eq(emailLogs.emailType, 'compliance_reminder'), eq(emailLogs.companyId, currentCompanyId()), gte(emailLogs.sentAt, today)))
      .limit(1);
    if (alreadySent.length > 0) {
      console.log("[Compliance] Reminder already sent today — skipping.");
      return { emailsSent: 0, docsFound: 0 };
    }

    // Fetch all three data sources in parallel
    const [expiringDocs, allVehicles, allCertifications] = await Promise.all([
      storage.getExpiringDocuments(60),
      storage.getVehicles(),
      storage.getActiveEmployeeCertificationsForCalendar(),
    ]);

    // Filter vehicles: active, has motDate, expiring within 60 days (or already expired)
    const expiringMots = allVehicles.filter(v => {
      if (v.status !== 'active') return false;
      if (!v.motDate) return false;
      return daysUntil(v.motDate) <= 60;
    });

    // Filter certifications: has expiryDate, expiring within 60 days (or already expired)
    const expiringCerts = allCertifications.filter(c => {
      if (!c.expiryDate) return false;
      return daysUntil(c.expiryDate) <= 60;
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
        const days = daysUntil(doc.expiryDate);
        const colour = statusColour(days);
        return `
          <tr>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;font-weight:600;">${doc.name}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${doc.type}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${doc.policyNumber || "—"}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${doc.insurer || "—"}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${formatDate(doc.expiryDate)}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;color:${colour};font-weight:700;">${days < 0 ? `${Math.abs(days)} days ago` : `${days} day${days !== 1 ? 's' : ''}`}</td>
          </tr>`;
      }).join('');
      insuranceSection = `
        <h3 style="color:#1e3a5f;margin:24px 0 8px;">Insurance Documents (${expiringDocs.length})</h3>
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="background:#f3f4f6;">
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Document</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Type</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Policy No.</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Insurer</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Expiry Date</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Days Remaining</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    // ── Fleet MOT section ───────────────────────────────────────────────────
    let motSection = '';
    if (expiringMots.length > 0) {
      const rows = expiringMots.map(v => {
        const days = daysUntil(v.motDate!);
        const colour = statusColour(days);
        const makeModel = [v.make, v.model].filter(Boolean).join(' ') || '—';
        return `
          <tr>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;font-weight:600;">${v.registration || '—'}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${makeModel}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${formatDate(v.motDate!)}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;color:${colour};font-weight:700;">${days < 0 ? `${Math.abs(days)} days ago` : `${days} day${days !== 1 ? 's' : ''}`}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;color:${colour};font-weight:700;">${statusLabel(days)}</td>
          </tr>`;
      }).join('');
      motSection = `
        <h3 style="color:#1e3a5f;margin:24px 0 8px;">Fleet MOTs (${expiringMots.length})</h3>
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="background:#f3f4f6;">
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Registration</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Make / Model</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">MOT Expiry</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Days Remaining</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Status</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    // ── Training certifications section ─────────────────────────────────────
    let trainingSection = '';
    if (expiringCerts.length > 0) {
      const rows = expiringCerts.map(c => {
        const days = daysUntil(c.expiryDate!);
        const colour = statusColour(days);
        const employeeName = [c.employee?.firstName, c.employee?.lastName].filter(Boolean).join(' ') || '—';
        const certName = c.certificationType?.name || '—';
        return `
          <tr>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;font-weight:600;">${employeeName}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${certName}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${formatDate(c.expiryDate!)}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;color:${colour};font-weight:700;">${days < 0 ? `${Math.abs(days)} days ago` : `${days} day${days !== 1 ? 's' : ''}`}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;color:${colour};font-weight:700;">${statusLabel(days)}</td>
          </tr>`;
      }).join('');
      trainingSection = `
        <h3 style="color:#1e3a5f;margin:24px 0 8px;">Training Certifications (${expiringCerts.length})</h3>
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="background:#f3f4f6;">
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Employee</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Certification</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Expiry Date</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Days Remaining</th>
              <th style="padding:10px 12px;border:1px solid #e5e7eb;text-align:left;">Status</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    // ── Subject line ─────────────────────────────────────────────────────────
    const subjectParts: string[] = [];
    if (expiringDocs.length > 0) subjectParts.push(`${expiringDocs.length} insurance doc${expiringDocs.length !== 1 ? 's' : ''}`);
    if (expiringMots.length > 0) subjectParts.push(`${expiringMots.length} MOT${expiringMots.length !== 1 ? 's' : ''}`);
    if (expiringCerts.length > 0) subjectParts.push(`${expiringCerts.length} training cert${expiringCerts.length !== 1 ? 's' : ''}`);
    const companyName = (await getCurrentCompany())?.name ?? 'Civcon Civils';
    const subject = `Daily Compliance Report (${companyName}): ${subjectParts.join(', ')} expiring soon`;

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
          <p style="margin-top:28px;color:#6b7280;font-size:14px;">This is an automated reminder from the ${companyName} Procurement Portal.</p>
        </div>
      </div>`;

    // ── Plain-text fallback ──────────────────────────────────────────────────
    const textLines: string[] = [];
    if (expiringDocs.length > 0) {
      textLines.push('INSURANCE DOCUMENTS:');
      expiringDocs.forEach(doc => {
        const days = daysUntil(doc.expiryDate);
        textLines.push(`  ${doc.name} (${doc.type}) — expires ${formatDate(doc.expiryDate)} (${days < 0 ? `${Math.abs(days)} days ago` : `${days} days`})`);
      });
    }
    if (expiringMots.length > 0) {
      textLines.push('\nFLEET MOTs:');
      expiringMots.forEach(v => {
        const days = daysUntil(v.motDate!);
        const makeModel = [v.make, v.model].filter(Boolean).join(' ') || 'Unknown';
        textLines.push(`  ${v.registration || 'Unknown'} (${makeModel}) — MOT expires ${formatDate(v.motDate!)} (${days < 0 ? `${Math.abs(days)} days ago` : `${days} days`})`);
      });
    }
    if (expiringCerts.length > 0) {
      textLines.push('\nTRAINING CERTIFICATIONS:');
      expiringCerts.forEach(c => {
        const days = daysUntil(c.expiryDate!);
        const name = [c.employee?.firstName, c.employee?.lastName].filter(Boolean).join(' ') || 'Unknown';
        textLines.push(`  ${name} — ${c.certificationType?.name || 'Unknown cert'} expires ${formatDate(c.expiryDate!)} (${days < 0 ? `${Math.abs(days)} days ago` : `${days} days`})`);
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
        emailType: 'compliance_reminder',
      });
      if (result.success) {
        successCount++;
      } else {
        console.error(`[Compliance] Failed to send reminder to ${email}:`, result.error);
      }
    }

    console.log(`[Compliance] Reminder sent to ${successCount}/${userEmails.length} users — ${expiringDocs.length} insurance docs, ${expiringMots.length} MOTs, ${expiringCerts.length} training certs.`);
    return { emailsSent: successCount, docsFound: totalItems };
  } catch (error) {
    console.error("[Compliance] Error in checkAndSendExpiryReminders:", error);
    return { emailsSent: 0, docsFound: 0 };
  }
}

const EXPIRED_CARDS_EMAIL_TYPE = 'training_expiry_alert';

/**
 * Daily alert listing every operative with an expired card or ticket, sent to
 * the recipients configured in Settings (default: project, contracts and site managers).
 * Only active employees are included: setting someone to Inactive (they've
 * left the business) stops them being reported.
 */
type ExpiredCardAlertResult = { emailsSent: number; operatives: number; expiredCards: number; recipients: number };
let expiredCardAlertsInFlight: Promise<ExpiredCardAlertResult> | null = null;

export function sendExpiredCardAlerts(): Promise<ExpiredCardAlertResult> {
  // The startup run, the daily timer and the cron endpoint can overlap; share
  // one run so the once-a-day check can't race and send twice.
  expiredCardAlertsInFlight ??= runExpiredCardAlerts().finally(() => {
    expiredCardAlertsInFlight = null;
  });
  return expiredCardAlertsInFlight;
}

async function runExpiredCardAlerts(): Promise<ExpiredCardAlertResult> {
  const none = { emailsSent: 0, operatives: 0, expiredCards: 0, recipients: 0 };
  try {
    const config = await getReportConfig('expired_cards_alert');
    if (!config.enabled) {
      console.log("[Expired cards] Alert is switched off in Settings — skipping.");
      return none;
    }

    const today = format(new Date(), 'yyyy-MM-dd');
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    // Once a day, even if the cron fires more than once. Sent emails leave the
    // queue for email_logs, so check both.
    const [queued, sent] = await Promise.all([
      db.select({ id: emailQueue.id }).from(emailQueue)
        .where(and(eq(emailQueue.emailType, EXPIRED_CARDS_EMAIL_TYPE), eq(emailQueue.companyId, currentCompanyId()), gte(emailQueue.createdAt, startOfToday))).limit(1),
      db.select({ id: emailLogs.id }).from(emailLogs)
        .where(and(eq(emailLogs.emailType, EXPIRED_CARDS_EMAIL_TYPE), eq(emailLogs.companyId, currentCompanyId()), gte(emailLogs.sentAt, startOfToday))).limit(1),
    ]);
    if (queued.length > 0 || sent.length > 0) {
      console.log("[Expired cards] Alert already sent today — skipping.");
      return none;
    }

    const [certifications, employees] = await Promise.all([
      storage.getActiveEmployeeCertificationsForCalendar(),
      storage.getEmployees(),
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

    const email = buildExpiredCardsEmail(expiredCards, today);
    if (!email) {
      console.log("[Expired cards] No active operatives with expired cards — no email sent.");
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
      else console.error(`[Expired cards] Failed to send alert to ${to}:`, result.error);
    }

    console.log(`[Expired cards] Alert sent to ${emailsSent}/${recipients.length} recipients — ${email.operativeCount} operatives, ${email.cardCount} expired cards.`);
    return { emailsSent, operatives: email.operativeCount, expiredCards: email.cardCount, recipients: recipients.length };
  } catch (error) {
    console.error("[Expired cards] Error in sendExpiredCardAlerts:", error);
    return none;
  }
}

// In-process scheduling removed — trigger via POST /api/internal/cron/compliance-reminders
// from an external daily cron (cron-job.org / GitHub Actions / Replit Scheduled Deployment).
