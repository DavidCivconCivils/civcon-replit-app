// Email bodies for outstanding work: the daily "waiting for you" digest and the weekly summary.
// Pure functions of their data, so they can be tested.
import { escapeHtml } from "./htmlEscape";
import { STAGES, STAGE_BY_KEY, ageLevel, daysWaiting, waitingLabel, RED_DAYS, type OutstandingItem, type StageKey } from "@shared/outstanding";
import { needByBadge } from "@shared/neededBy";

const AGE_STYLE = {
  ok: "background:#eef0f3;color:#444",
  amber: "background:#fdf0c4;color:#7a5300",
  red: "background:#fde2e2;color:#a11",
} as const;

const PER_COMPANY_LIMIT = 40;

function ageCell(since: string | null, now: number): string {
  const days = daysWaiting(since, now);
  return `<span style="display:inline-block;padding:2px 8px;border-radius:10px;font-size:12px;${AGE_STYLE[ageLevel(days)]}">${escapeHtml(waitingLabel(days))}</span>`;
}

function neededByCell(deliveryDate: string | null, now: number): string {
  const badge = needByBadge(deliveryDate, now);
  if (!badge) return "";
  const style = AGE_STYLE[badge.level === "overdue" ? "red" : badge.level === "soon" ? "amber" : "ok"];
  return `<span style="display:inline-block;padding:2px 8px;border-radius:10px;font-size:12px;${style}">${escapeHtml(badge.label)}</span>`;
}

function money(value: string | null): string {
  const n = Number(value);
  return Number.isFinite(n) ? `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "";
}

export type DigestInput = {
  firstName: string | null;
  companies: { companyId: number; name: string }[];
  items: OutstandingItem[];
  appUrl: string;
  now?: number;
};

/** The daily digest for one person; null when nothing is waiting for them. */
export function buildDigestEmail({ firstName, companies, items, appUrl, now = Date.now() }: DigestInput) {
  if (!items.length) return null;
  const overdue = items.filter((i) => daysWaiting(i.since, now) >= RED_DAYS).length;
  const withItems = companies.filter((c) => items.some((i) => i.companyId === c.companyId));
  const subject = `${items.length} item${items.length === 1 ? "" : "s"} waiting for you${overdue ? ` (${overdue} overdue)` : ""}`;

  const sections = withItems.map((company) => {
    const mine = items.filter((i) => i.companyId === company.companyId); // already soonest needed first
    const rows = mine.slice(0, PER_COMPANY_LIMIT).map((i) => `
      <tr>
        <td style="padding:6px 8px;border-bottom:1px solid #eee"><strong>${escapeHtml(i.number)}</strong><br><span style="color:#666;font-size:12px">${escapeHtml(STAGE_BY_KEY.get(i.stage)!.label)}</span></td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;font-size:13px">${escapeHtml(i.projectName ?? "")}${i.requestedByName ? `<br><span style="color:#666;font-size:12px">${escapeHtml(i.requestedByName)}</span>` : ""}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;font-size:13px;text-align:right;white-space:nowrap">${escapeHtml(money(i.totalAmount))}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${neededByCell(i.deliveryDate, now)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap"><span style="color:#666;font-size:12px">waiting</span> ${ageCell(i.since, now)}</td>
      </tr>`).join("");
    const more = mine.length > PER_COMPANY_LIMIT ? `<p style="color:#666;font-size:12px">…and ${mine.length - PER_COMPANY_LIMIT} more.</p>` : "";
    return `
      <h3 style="margin:24px 0 6px">${escapeHtml(company.name)} <span style="color:#666;font-weight:normal">(${mine.length})</span></h3>
      <table cellspacing="0" style="width:100%;border-collapse:collapse">${rows}</table>${more}`;
  }).join("");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:720px;color:#222">
      <p>Good morning${firstName ? ` ${escapeHtml(firstName)}` : ""},</p>
      <p>These are waiting for you${withItems.length > 1 ? ` across ${withItems.length} companies` : ""}, soonest needed first.${overdue ? ` <strong style="color:#a11">${overdue} have waited ${RED_DAYS} days or more.</strong>` : ""}</p>
      ${sections}
      <p style="margin-top:24px"><a href="${escapeHtml(appUrl)}/my-work" style="background:#1a5276;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Open My work</a></p>
      <p style="color:#888;font-size:12px">You get this on weekday mornings only when something is waiting for you.</p>
    </div>`;
  const text = [
    `${subject}.`,
    ...withItems.map((c) => {
      const mine = items.filter((i) => i.companyId === c.companyId);
      return `\n${c.name} (${mine.length})\n` + mine.slice(0, PER_COMPANY_LIMIT)
        .map((i) => {
          const needed = needByBadge(i.deliveryDate, now);
          return `- ${i.number}: ${STAGE_BY_KEY.get(i.stage)!.label}, waiting ${waitingLabel(daysWaiting(i.since, now))}${needed ? ` (${needed.label.toLowerCase()})` : ""}`;
        }).join("\n");
    }),
    `\nOpen My work: ${appUrl}/my-work`,
  ].join("\n");
  return { subject, html, text };
}

export type WeeklyCompany = { name: string; items: OutstandingItem[] };

/** The Monday summary for managers: every company, every stage, with the longest waits. */
export function buildWeeklySummaryEmail(companies: WeeklyCompany[], appUrl: string, now = Date.now()) {
  const total = companies.reduce((n, c) => n + c.items.length, 0);
  const overdueTotal = companies.reduce((n, c) => n + c.items.filter((i) => daysWaiting(i.since, now) >= RED_DAYS).length, 0);
  const subject = `Weekly outstanding summary: ${total} waiting${overdueTotal ? `, ${overdueTotal} overdue` : ""}`;
  const head = STAGES.map((s) => `<th style="padding:6px 8px;text-align:center;font-size:12px">${escapeHtml(s.short)}</th>`).join("");
  const rows = companies.map((c) => {
    const cells = STAGES.map((s) => {
      const at = c.items.filter((i) => i.stage === (s.key as StageKey));
      return `<td style="padding:6px 8px;text-align:center;border-bottom:1px solid #eee">${at.length || "–"}</td>`;
    }).join("");
    const overdue = c.items.filter((i) => daysWaiting(i.since, now) >= RED_DAYS).length;
    const oldest = c.items[0]; // oldest first
    return `<tr>
      <td style="padding:6px 8px;border-bottom:1px solid #eee"><strong>${escapeHtml(c.name)}</strong></td>${cells}
      <td style="padding:6px 8px;text-align:center;border-bottom:1px solid #eee;${overdue ? "color:#a11;font-weight:bold" : ""}">${overdue || "–"}</td>
      <td style="padding:6px 8px;text-align:right;border-bottom:1px solid #eee">${oldest ? `${escapeHtml(oldest.number)} ${ageCell(oldest.since, now)}` : "Up to date"}</td>
    </tr>`;
  }).join("");
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:820px;color:#222">
      <p>What's waiting in each company this week. Overdue means waiting ${RED_DAYS} days or more.</p>
      <table cellspacing="0" style="width:100%;border-collapse:collapse">
        <tr style="background:#f4f6f8"><th style="padding:6px 8px;text-align:left;font-size:12px">Company</th>${head}<th style="padding:6px 8px;font-size:12px">Overdue</th><th style="padding:6px 8px;text-align:right;font-size:12px">Longest waiting</th></tr>
        ${rows}
      </table>
      <p style="margin-top:20px"><a href="${escapeHtml(appUrl)}/dashboard">Open the app</a></p>
    </div>`;
  const text = [subject, ...companies.map((c) => `${c.name}: ${c.items.length} waiting`)].join("\n");
  return { subject, html, text };
}
