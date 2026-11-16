// Scheduled outstanding-work jobs, on weekday mornings (UK time):
// - the "waiting for you" digest email to everyone with something waiting;
// - an in-app reminder to approvers of each company with overdue items;
// - on Mondays, a per-company summary email to managers.
// Several server instances may run this; each job is claimed once per day in system_settings,
// so it is sent once. If no instance is up at the scheduled time, it runs at the next start.
import { sql } from "drizzle-orm";
import { db } from "./db";
import { storage } from "./storage";
import { can } from "./permissions";
import { sendEmail } from "./email";
import { getAppBaseUrl } from "./appUrl";
import { listActiveCompanySummaries, getCompanyUserIds } from "./companies";
import { runWithCompany } from "./companyContext";
import { listOutstandingItems, outstandingForUser } from "./outstanding";
import { buildDigestEmail, buildWeeklySummaryEmail } from "./outstandingEmails";
import { STAGES, STAGE_BY_KEY, RED_DAYS, daysWaiting, waitingLabel } from "@shared/outstanding";

const RUN_AT = { hour: 7, minute: 30 }; // Europe/London
const CHECK_EVERY_MS = 10 * 60 * 1000;

/** Today's date, weekday and time in the UK. */
export function londonNow(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date).map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: parts.weekday as string, // Mon..Sun
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** Whether the morning jobs are due now (weekdays from 07:30 UK). */
export function jobsDue(date = new Date()): boolean {
  const now = londonNow(date);
  return !["Sat", "Sun"].includes(now.weekday) && now.minutes >= RUN_AT.hour * 60 + RUN_AT.minute;
}

/** Claims a job for a day; true for exactly one caller per job and day. */
async function claim(job: string, day: string): Promise<boolean> {
  const value = JSON.stringify({ date: day, claimedAt: new Date().toISOString() });
  const result = await db.execute(sql`
    INSERT INTO system_settings (key, value, updated_at) VALUES (${job}, ${value}::jsonb, now())
    ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()
    WHERE system_settings.value->>'date' IS DISTINCT FROM excluded.value->>'date'
    RETURNING key`);
  return result.rows.length > 0;
}

export async function sendDigests(): Promise<number> {
  const appUrl = getAppBaseUrl();
  let sent = 0;
  for (const user of await storage.getUsers()) {
    if (user.isActive === false || !user.email) continue;
    try {
      if (!(await can(user, "outstanding.digest"))) continue;
      const data = await outstandingForUser(user);
      const email = buildDigestEmail({ firstName: user.firstName, companies: data.companies, items: data.items, appUrl });
      if (!email) continue;
      const result = await sendEmail({ to: user.email, ...email, emailType: "outstanding_digest" });
      if (result.success) sent++;
    } catch (error) {
      console.error(`[outstanding] digest for ${user.email} failed:`, error);
    }
  }
  return sent;
}

/** One in-app reminder per approver per company with items waiting RED_DAYS or more. */
export async function sendOverdueReminders(): Promise<number> {
  let created = 0;
  const users = new Map((await storage.getUsers()).map((u) => [u.id, u]));
  for (const company of await listActiveCompanySummaries()) {
    const overdue = (await listOutstandingItems([company.id], STAGES.map((s) => s.key)))
      .filter((i) => daysWaiting(i.since) >= RED_DAYS);
    if (!overdue.length) continue;
    for (const userId of await getCompanyUserIds(company.id)) {
      const user = users.get(userId);
      if (!user || user.isActive === false) continue;
      const mine = [];
      for (const item of overdue) if (await can(user, STAGE_BY_KEY.get(item.stage)!.permission)) mine.push(item);
      if (!mine.length) continue;
      const oldest = mine[0];
      const stage = STAGE_BY_KEY.get(oldest.stage)!;
      await runWithCompany(company.id, () => storage.createNotification({
        userId,
        type: "outstanding_overdue",
        title: `${mine.length} overdue in ${company.name}`,
        message: `${mine.length} item${mine.length === 1 ? " has" : "s have"} been waiting ${RED_DAYS}+ days for you in ${company.name}. Oldest: ${oldest.number} (${stage.label.toLowerCase()}), ${waitingLabel(daysWaiting(oldest.since))}.`,
        entityType: oldest.kind,
        entityId: oldest.id,
        actionUrl: stage.href,
        priority: "high",
      } as any));
      created++;
    }
  }
  return created;
}

export async function sendWeeklySummaries(): Promise<number> {
  const companies = [];
  for (const company of await listActiveCompanySummaries()) {
    companies.push({ name: company.name, items: await listOutstandingItems([company.id], STAGES.map((s) => s.key)) });
  }
  const email = buildWeeklySummaryEmail(companies, getAppBaseUrl());
  let sent = 0;
  for (const user of await storage.getUsers()) {
    if (user.isActive === false || !user.email) continue;
    if (!(await can(user, "outstanding.weekly_summary"))) continue;
    const result = await sendEmail({ to: user.email, ...email, emailType: "outstanding_weekly" });
    if (result.success) sent++;
  }
  return sent;
}

/** Runs whichever of today's jobs are due and not yet done (by any instance). */
export async function runOutstandingJobs(force = false): Promise<void> {
  if (!force && !jobsDue()) return;
  const today = londonNow();
  const jobs: [string, () => Promise<number>, string][] = [
    ["outstanding_digest", sendDigests, "digest emails"],
    ["outstanding_overdue", sendOverdueReminders, "overdue reminders"],
  ];
  if (today.weekday === "Mon" || force) jobs.push(["outstanding_weekly", sendWeeklySummaries, "weekly summaries"]);
  for (const [key, job, label] of jobs) {
    try {
      if (!force && !(await claim(key, today.date))) continue;
      const count = await job();
      console.log(`[outstanding] ${label}: ${count} sent`);
    } catch (error) {
      console.error(`[outstanding] ${label} failed:`, error);
    }
  }
}

export function startOutstandingJobs(): void {
  const tick = () => void runOutstandingJobs().catch((e) => console.error("[outstanding] jobs failed:", e));
  setInterval(tick, CHECK_EVERY_MS);
  setTimeout(tick, 60_000); // after boot settles: catches up if no instance was up at 07:30
  console.log("[outstanding] Digest and reminders scheduled for weekdays from 07:30 UK time.");
}
