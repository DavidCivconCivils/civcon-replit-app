// Builds the daily driver-behaviour email (speeding and idling from RAM Tracking).
// Pure so it can be unit-tested without a database or network.
import { escapeHtml } from "./htmlEscape";
import type { BehaviourRow } from "./ramTracking";

export const OVERSPEED_ALERT_EVENTS = 1;
export const IDLE_ALERT_MINUTES = 30;

export type BehaviourEmail = { subject: string; html: string; text: string; vehicleCount: number };

const cell = "padding:8px 12px;border:1px solid #e5e7eb;";

/** Rows that crossed a threshold, worst first. */
export function flaggedRows(rows: BehaviourRow[]): BehaviourRow[] {
  return rows.filter((r) => r.overspeedEvents >= OVERSPEED_ALERT_EVENTS || r.idleMinutes >= IDLE_ALERT_MINUTES);
}

/** `dateLabel` is the day the figures cover, already formatted for people (e.g. 17/11/2026). Null when nothing is flagged. */
export function buildBehaviourEmail(rows: BehaviourRow[], dateLabel: string, companyName?: string): BehaviourEmail | null {
  const flagged = flaggedRows(rows);
  if (flagged.length === 0) return null;

  const count = `${flagged.length} vehicle${flagged.length === 1 ? "" : "s"}`;
  const subject = `Driver behaviour: ${count} flagged on ${dateLabel}${companyName ? ` - ${companyName}` : ""}`;
  const intro = `Vehicles with ${OVERSPEED_ALERT_EVENTS}+ speeding event(s) or ${IDLE_ALERT_MINUTES}+ minutes idling on ${dateLabel}, from RAM Tracking.`;

  const body = flagged
    .map(
      (r) => `
        <tr>
          <td style="${cell}font-family:monospace;">${escapeHtml(r.registration)}</td>
          <td style="${cell}">${escapeHtml(r.driver ?? "-")}</td>
          <td style="${cell}text-align:right;${r.overspeedEvents >= OVERSPEED_ALERT_EVENTS ? "color:#991b1b;font-weight:bold;" : ""}">${r.overspeedEvents}</td>
          <td style="${cell}text-align:right;">${r.idleEvents}</td>
          <td style="${cell}text-align:right;${r.idleMinutes >= IDLE_ALERT_MINUTES ? "font-weight:bold;" : ""}">${r.idleMinutes}</td>
          <td style="${cell}text-align:right;">${r.miles}</td>
        </tr>`,
    )
    .join("");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:720px;">
      <h2 style="margin-bottom:4px;">Driver behaviour</h2>
      <p>${escapeHtml(intro)}</p>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f3f4f6;">
            <th style="${cell}text-align:left;">Vehicle</th>
            <th style="${cell}text-align:left;">Driver</th>
            <th style="${cell}text-align:right;">Speeding events</th>
            <th style="${cell}text-align:right;">Idling events</th>
            <th style="${cell}text-align:right;">Idle min</th>
            <th style="${cell}text-align:right;">Miles</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;

  const text = [
    intro,
    "",
    ...flagged.map((r) => `${r.registration} (${r.driver ?? "no driver"}): ${r.overspeedEvents} speeding, ${r.idleEvents} idling events, ${r.idleMinutes} idle min, ${r.miles} miles`),
  ].join("\n");

  return { subject, html, text, vehicleCount: flagged.length };
}
