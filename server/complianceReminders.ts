import { storage } from "./storage";
import { sendEmail } from "./email";
import { db } from "./db";
import { emailLogs } from "@shared/schema";
import { and, eq, gte } from "drizzle-orm";

export async function checkAndSendExpiryReminders(): Promise<{ emailsSent: number; docsFound: number }> {
  try {
    console.log("[Compliance] Checking for expiring insurance documents...");
    const expiringDocs = await storage.getExpiringDocuments(60);

    if (expiringDocs.length === 0) {
      console.log("[Compliance] No documents expiring within 60 days.");
      return { emailsSent: 0, docsFound: 0 };
    }

    const [adminUsers, financeUsers] = await Promise.all([
      storage.getUsersByRole("admin"),
      storage.getUsersByRole("finance"),
    ]);
    const userEmails = [...adminUsers, ...financeUsers]
      .map(u => u.email)
      .filter(Boolean) as string[];

    if (userEmails.length === 0) {
      console.log("[Compliance] No admin or finance users found to notify.");
      return { emailsSent: 0, docsFound: expiringDocs.length };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Deduplication: skip if a compliance_reminder was already sent today
    const alreadySent = await db
      .select({ id: emailLogs.id })
      .from(emailLogs)
      .where(and(eq(emailLogs.emailType, 'compliance_reminder'), gte(emailLogs.sentAt, today)))
      .limit(1);
    if (alreadySent.length > 0) {
      console.log("[Compliance] Reminder already sent today — skipping.");
      return { emailsSent: 0, docsFound: expiringDocs.length };
    }

    const tableRows = expiringDocs.map(doc => {
      const expiry = new Date(typeof doc.expiryDate === 'string' && !doc.expiryDate.includes('T') ? doc.expiryDate + 'T00:00:00' : doc.expiryDate);
      const daysRemaining = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      const colour = daysRemaining <= 30 ? "#dc2626" : daysRemaining <= 60 ? "#d97706" : "#16a34a";
      return `
        <tr>
          <td style="padding:8px 12px;border:1px solid #e5e7eb;font-weight:600;">${doc.name}</td>
          <td style="padding:8px 12px;border:1px solid #e5e7eb;">${doc.type}</td>
          <td style="padding:8px 12px;border:1px solid #e5e7eb;">${doc.policyNumber || "—"}</td>
          <td style="padding:8px 12px;border:1px solid #e5e7eb;">${doc.insurer || "—"}</td>
          <td style="padding:8px 12px;border:1px solid #e5e7eb;">${expiry.toLocaleDateString("en-GB")}</td>
          <td style="padding:8px 12px;border:1px solid #e5e7eb;color:${colour};font-weight:700;">${daysRemaining} day${daysRemaining !== 1 ? "s" : ""}</td>
        </tr>`;
    }).join("");

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:700px;margin:0 auto;">
        <div style="background:#1e3a5f;padding:20px;border-radius:8px 8px 0 0;">
          <h2 style="color:white;margin:0;">Compliance Reminder — Insurance Documents Expiring Soon</h2>
        </div>
        <div style="padding:24px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;">
          <p>The following insurance documents are expiring within the next <strong>60 days</strong>. Please arrange renewals to maintain compliance.</p>
          <table style="width:100%;border-collapse:collapse;margin-top:16px;">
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
            <tbody>${tableRows}</tbody>
          </table>
          <p style="margin-top:20px;color:#6b7280;font-size:14px;">This is an automated reminder from the Civcon Civils Procurement Portal.</p>
        </div>
      </div>`;

    const text = expiringDocs.map(doc => {
      const expiry = new Date(typeof doc.expiryDate === 'string' && !doc.expiryDate.includes('T') ? doc.expiryDate + 'T00:00:00' : doc.expiryDate);
      const daysRemaining = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      return `${doc.name} (${doc.type}) — expires ${expiry.toLocaleDateString("en-GB")} (${daysRemaining} days remaining)`;
    }).join("\n");

    const subject = `Compliance Reminder: ${expiringDocs.length} Insurance Document${expiringDocs.length !== 1 ? "s" : ""} Expiring Soon`;
    const plainText = `The following insurance documents are expiring within 60 days:\n\n${text}`;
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

    console.log(`[Compliance] Reminder sent to ${successCount}/${userEmails.length} users for ${expiringDocs.length} expiring documents.`);
    return { emailsSent: successCount, docsFound: expiringDocs.length };
  } catch (error) {
    console.error("[Compliance] Error in checkAndSendExpiryReminders:", error);
    return { emailsSent: 0, docsFound: 0 };
  }
}

export function startReminderScheduler(): void {
  const scheduleNext = () => {
    const now = new Date();
    const next = new Date();
    next.setHours(4, 0, 0, 0);
    if (next <= now) {
      // 04:00 already passed today — schedule for tomorrow
      next.setDate(next.getDate() + 1);
    }
    const msUntilNext = next.getTime() - now.getTime();
    console.log(`[Compliance] Reminder scheduler started — next run at ${next.toISOString()}`);
    setTimeout(() => {
      checkAndSendExpiryReminders();
      setInterval(checkAndSendExpiryReminders, 24 * 60 * 60 * 1000);
    }, msUntilNext);
  };
  scheduleNext();
}
