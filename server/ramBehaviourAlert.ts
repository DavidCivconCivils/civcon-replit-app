// Daily driver-behaviour email: yesterday's speeding and idling from RAM Tracking.
import { storage } from "./storage";
import { sendEmail } from "./email";
import { londonToday } from "@shared/trainingImport";
import { getReportConfig, resolveReportRecipients } from "./reportSettings";
import { alreadySentToday, withJobLock } from "./complianceReminders";
import { getCurrentCompany } from "./companies";
import { buildBehaviourEmail } from "./ramBehaviourEmail";
import { fetchGreenReport, isRamConfigured, normaliseReg, summariseBehaviour } from "./ramTracking";

const EMAIL_TYPE = "driver_behaviour_alert";

export interface BehaviourAlertResult { emailsSent: number; flagged: number; recipients: number; skipped?: string }

export async function sendBehaviourAlerts(): Promise<BehaviourAlertResult> {
  const none: BehaviourAlertResult = { emailsSent: 0, flagged: 0, recipients: 0 };
  if (!isRamConfigured()) return { ...none, skipped: "not_configured" };
  try {
    return (await withJobLock(EMAIL_TYPE, () => sendLocked(none))) ?? { ...none, skipped: "already_running" };
  } catch (error) {
    console.error("[Driver behaviour] Error:", error);
    return { ...none, skipped: "error" };
  }
}

async function sendLocked(none: BehaviourAlertResult): Promise<BehaviourAlertResult> {
  const config = await getReportConfig("driver_behaviour_alert");
  if (!config.enabled) return { ...none, skipped: "switched_off" };

  const today = londonToday();
  if (await alreadySentToday(EMAIL_TYPE, today)) return { ...none, skipped: "already_sent" };

  const to = new Date(`${today}T00:00:00Z`);
  const from = new Date(to.getTime() - 86_400_000);
  const vehicles = await storage.getVehicles();
  const drivers = new Map(vehicles.map((v) => [normaliseReg(v.registration), v.trackedDriver || v.driver]));
  const entries = (await fetchGreenReport(from, to)).filter((e) => drivers.has(normaliseReg(e.vehicleRegistration)));

  const [y, m, d] = from.toISOString().slice(0, 10).split("-");
  const email = buildBehaviourEmail(summariseBehaviour(entries, drivers), `${d}/${m}/${y}`, (await getCurrentCompany())?.name);
  if (!email) return { ...none, skipped: "nothing_flagged" };

  const recipients = await resolveReportRecipients(config);
  if (recipients.length === 0) return { ...none, flagged: email.vehicleCount, skipped: "no_recipients" };

  let emailsSent = 0;
  for (const address of recipients) {
    const result = await sendEmail({ to: address, subject: email.subject, text: email.text, html: email.html, emailType: EMAIL_TYPE });
    if (result.success) emailsSent++;
    else console.error(`[Driver behaviour] Failed to queue an alert: ${result.error}`);
  }
  console.log(`[Driver behaviour] Sent to ${emailsSent}/${recipients.length} recipients, ${email.vehicleCount} vehicles flagged.`);
  return { emailsSent, flagged: email.vehicleCount, recipients: recipients.length };
}
