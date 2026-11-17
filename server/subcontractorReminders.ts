import { sendEmail } from "./email";
import { db } from "./db";
import { subcontractors, subcontractorCertifications } from "@shared/schema";
import { and, eq } from "drizzle-orm";
import { currentCompanyId } from "./companyContext";
import { getCurrentCompany } from "./companies";
import { ukToday } from "@shared/expiry";
import { alreadySentToday, withJobLock } from "./complianceReminders";
import { getReportConfig, resolveReportRecipients } from "./reportSettings";

type ExpiredItem = {
  subcontractor: string;
  contact: string;
  item: string;
  reference: string;
  expiry: Date;
};

function daysAgo(date: Date, today: Date): number {
  return Math.max(1, Math.floor((today.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const SUBCONTRACTOR_EMAIL_TYPE = "subcontractor_expiry_reminder";

type ReminderResult = { emailsSent: number; itemsFound: number };

export async function checkAndSendSubcontractorExpiryReminders(): Promise<ReminderResult> {
  try {
    // The lock stops overlapping runs (cron plus the in-process schedule) both passing the duplicate check.
    const result = await withJobLock(SUBCONTRACTOR_EMAIL_TYPE, sendSubcontractorReminders);
    if (result === null) console.log("[Subcontractors] Another run is already sending today's reminder — skipping.");
    return result ?? { emailsSent: 0, itemsFound: 0 };
  } catch (error) {
    console.error("[Subcontractors] Error in checkAndSendSubcontractorExpiryReminders:", error);
    return { emailsSent: 0, itemsFound: 0 };
  }
}

async function sendSubcontractorReminders(): Promise<ReminderResult> {
  {
    console.log("[Subcontractors] Checking for expired subcontractor insurance and certifications...");

    const config = await getReportConfig("subcontractor_expiry");
    if (!config.enabled) {
      console.log("[Subcontractors] Alert is switched off in Settings — skipping.");
      return { emailsSent: 0, itemsFound: 0 };
    }

    // UK midnight, not server-local, so the cutoff matches the other reminder jobs.
    const todayStr = ukToday();
    const today = new Date(`${todayStr}T00:00:00Z`);

    // Deduplication: skip if today's alert is already queued or sent
    if (await alreadySentToday(SUBCONTRACTOR_EMAIL_TYPE, todayStr)) {
      console.log("[Subcontractors] Reminder already sent today — skipping.");
      return { emailsSent: 0, itemsFound: 0 };
    }

    const activeSubs = await db
      .select()
      .from(subcontractors)
      .where(and(eq(subcontractors.status, "active"), eq(subcontractors.companyId, currentCompanyId())));

    const allCerts = await db
      .select({
        subcontractorId: subcontractorCertifications.subcontractorId,
        name: subcontractorCertifications.certificationName,
        certId: subcontractorCertifications.certificationId,
        expiryDate: subcontractorCertifications.expiryDate,
      })
      .from(subcontractorCertifications)
      .innerJoin(subcontractors, eq(subcontractors.id, subcontractorCertifications.subcontractorId))
      .where(eq(subcontractors.companyId, currentCompanyId()));

    // A certificate replaced by a later one of the same name is no longer a problem: only each
    // certificate's latest copy counts, and only when that one has expired.
    const latestByCert = new Map<string, (typeof allCerts)[number]>();
    for (const c of allCerts) {
      const key = `${c.subcontractorId}:${c.name.trim().toLowerCase()}`;
      const kept = latestByCert.get(key);
      if (!kept || c.expiryDate > kept.expiryDate) latestByCert.set(key, c);
    }
    const expiredCerts = Array.from(latestByCert.values()).filter(c => c.expiryDate < today);

    const activeById = new Map(activeSubs.map(s => [s.id, s]));
    const contactOf = (s: { contactPerson: string | null; email: string | null }) =>
      [s.contactPerson, s.email].filter(Boolean).join(" · ") || "—";
    const items: ExpiredItem[] = [];

    for (const s of activeSubs) {
      if (s.publicLiabilityExpiryDate < today) {
        items.push({
          subcontractor: s.name,
          contact: contactOf(s),
          item: "Public Liability Insurance",
          reference: s.publicLiabilityPolicyNumber,
          expiry: s.publicLiabilityExpiryDate,
        });
      }
      if (s.employerLiabilityExpiryDate < today) {
        items.push({
          subcontractor: s.name,
          contact: contactOf(s),
          item: "Employer Liability Insurance",
          reference: s.employerLiabilityPolicyNumber,
          expiry: s.employerLiabilityExpiryDate,
        });
      }
    }

    for (const c of expiredCerts) {
      const s = activeById.get(c.subcontractorId);
      if (!s) continue; // inactive subcontractors are ignored
      items.push({
        subcontractor: s.name,
        contact: contactOf(s),
        item: `Certification: ${c.name}`,
        reference: c.certId,
        expiry: c.expiryDate,
      });
    }

    if (items.length === 0) {
      console.log("[Subcontractors] Nothing expired — no email sent.");
      return { emailsSent: 0, itemsFound: 0 };
    }

    items.sort((a, b) => a.subcontractor.localeCompare(b.subcontractor) || a.expiry.getTime() - b.expiry.getTime());

    // Recipients come from Settings (default: admin, finance and compliance users).
    const userEmails = await resolveReportRecipients(config);

    if (userEmails.length === 0) {
      console.log("[Subcontractors] No recipients configured in Settings — nothing to send.");
      return { emailsSent: 0, itemsFound: items.length };
    }

    const companyName = (await getCurrentCompany())?.name ?? "Civcon Civils";
    const cell = "padding:8px 12px;border:1px solid #e5e7eb;";
    const head = "padding:10px 12px;border:1px solid #e5e7eb;text-align:left;";
    const rows = items.map(i => `
          <tr>
            <td style="${cell}font-weight:600;">${escapeHtml(i.subcontractor)}</td>
            <td style="${cell}">${escapeHtml(i.contact)}</td>
            <td style="${cell}">${escapeHtml(i.item)}</td>
            <td style="${cell}">${escapeHtml(i.reference || "—")}</td>
            <td style="${cell}">${i.expiry.toLocaleDateString("en-GB")}</td>
            <td style="${cell}color:#dc2626;font-weight:700;">${daysAgo(i.expiry, today)} days ago</td>
          </tr>`).join("");

    const count = items.length;
    const subject = `Subcontractor Compliance: ${count} expired item${count !== 1 ? "s" : ""} need attention`;
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:800px;margin:0 auto;">
        <div style="background:#1e3a5f;padding:20px;border-radius:8px 8px 0 0;">
          <h2 style="color:white;margin:0;">Expired Subcontractor Documents</h2>
          <p style="color:#93c5fd;margin:4px 0 0;">Active subcontractors with expired insurance or certifications</p>
        </div>
        <div style="padding:24px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;">
          <p>The following items have expired. Please obtain updated documents before further work is assigned.</p>
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="${head}">Subcontractor</th>
                <th style="${head}">Contact</th>
                <th style="${head}">Item</th>
                <th style="${head}">Policy / Cert No.</th>
                <th style="${head}">Expired</th>
                <th style="${head}">Overdue</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
          <p style="margin-top:28px;color:#6b7280;font-size:14px;">This is an automated reminder from the ${companyName} Procurement Portal.</p>
        </div>
      </div>`;

    const plainText = `Expired subcontractor documents:\n\n${items
      .map(i => `  ${i.subcontractor} — ${i.item} (${i.reference || "no ref"}) expired ${i.expiry.toLocaleDateString("en-GB")} (${daysAgo(i.expiry, today)} days ago)`)
      .join("\n")}`;

    let successCount = 0;
    for (const email of userEmails) {
      const result = await sendEmail({
        to: email,
        subject,
        text: plainText,
        html,
        emailType: SUBCONTRACTOR_EMAIL_TYPE,
      });
      if (result.success) {
        successCount++;
      } else {
        console.error(`[Subcontractors] Failed to send reminder to ${email}:`, result.error);
      }
    }

    console.log(`[Subcontractors] Reminder sent to ${successCount}/${userEmails.length} users — ${count} expired items.`);
    return { emailsSent: successCount, itemsFound: count };
  }
}
