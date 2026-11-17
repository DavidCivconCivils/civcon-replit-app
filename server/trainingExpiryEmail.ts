// Builds the daily "expired cards" email sent to project managers, contracts
// managers and site managers. Pure so it can be unit-tested without a database.
import { daysBetween } from "@shared/trainingImport";
import { escapeHtml } from "./htmlEscape";

export type ExpiredCard = {
  employeeId: number;
  employeeName: string;
  jobRole: string | null;
  phone: string | null;
  certificationName: string;
  cardNumber: string | null;
  expiryDate: string; // YYYY-MM-DD
};

/** An active operative with required certification types they hold no record of at all. */
export type MissingTraining = {
  employeeId: number;
  employeeName: string;
  jobRole: string | null;
  phone: string | null;
  certificationNames: string[];
};

export type ExpiredCardsEmail = {
  subject: string;
  html: string;
  text: string;
  operativeCount: number;
  cardCount: number;
  missingOperativeCount: number;
};

function ukDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const cell = "padding:8px 12px;border:1px solid #e5e7eb;";

export function buildExpiredCardsEmail(cards: ExpiredCard[], today: string, companyName?: string, missing: MissingTraining[] = []): ExpiredCardsEmail | null {
  if (cards.length === 0 && missing.length === 0) return null;

  const missingSorted = [...missing].sort((a, b) => a.employeeName.localeCompare(b.employeeName));
  const missingHtml = missingSorted.length === 0 ? "" : `
          <h3 style="color:#991b1b;margin:24px 0 8px;">Missing required training (${plural(missingSorted.length, "operative")})</h3>
          <p>These operatives have no record at all of a certification that is marked as required.</p>
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="${cell}text-align:left;">Operative</th>
                <th style="${cell}text-align:left;">Missing</th>
              </tr>
            </thead>
            <tbody>${missingSorted.map((m) => {
              const details = [m.jobRole, m.phone].filter(Boolean).map((v) => escapeHtml(v!)).join(" · ");
              return `
              <tr>
                <td style="${cell}font-weight:600;">${escapeHtml(m.employeeName)}${details ? ` <span style="font-weight:400;color:#6b7280;">— ${details}</span>` : ""}</td>
                <td style="${cell}">${m.certificationNames.map((n) => escapeHtml(n)).join(", ")}</td>
              </tr>`;
            }).join("")}</tbody>
          </table>`;
  const missingText = missingSorted.length === 0 ? "" : [
    "",
    `MISSING REQUIRED TRAINING (${plural(missingSorted.length, "operative")})`,
    ...missingSorted.map((m) => `  - ${m.employeeName}: ${m.certificationNames.join(", ")}`),
  ].join("\n");

  const byOperative = new Map<number, ExpiredCard[]>();
  for (const card of cards) {
    byOperative.set(card.employeeId, [...(byOperative.get(card.employeeId) ?? []), card]);
  }
  const operatives = Array.from(byOperative.values())
    .map((list) => list.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)))
    .sort((a, b) => a[0].employeeName.localeCompare(b[0].employeeName));

  const subject = cards.length === 0
    ? `Missing required training: ${plural(missingSorted.length, "operative")} (${ukDate(today)})`
    : `Expired cards: ${plural(operatives.length, "operative")} must re-upload or leave site (${ukDate(today)})`;
  const warning =
    "Anything out of date means the groundworker must either upload their renewed card or leave site, in line with HS&E requirements.";

  const rows = operatives
    .map((list) => {
      const first = list[0];
      const details = [first.jobRole, first.phone].filter(Boolean).map((v) => escapeHtml(v!)).join(" · ");
      const header = `
          <tr style="background:#fef2f2;">
            <td colspan="4" style="${cell}font-weight:700;color:#991b1b;">
              ${escapeHtml(first.employeeName)}${details ? ` <span style="font-weight:400;color:#6b7280;">— ${details}</span>` : ""}
            </td>
          </tr>`;
      const cardRows = list
        .map((card) => {
          const overdue = -daysBetween(today, card.expiryDate);
          return `
          <tr>
            <td style="${cell}">${escapeHtml(card.certificationName)}</td>
            <td style="${cell}font-family:monospace;">${card.cardNumber ? escapeHtml(card.cardNumber) : "—"}</td>
            <td style="${cell}">${ukDate(card.expiryDate)}</td>
            <td style="${cell}color:#dc2626;font-weight:700;">${plural(overdue, "day")}</td>
          </tr>`;
        })
        .join("");
      return header + cardRows;
    })
    .join("");

  const html = `
      <div style="font-family:Arial,sans-serif;max-width:800px;margin:0 auto;">
        <div style="background:#991b1b;padding:20px;border-radius:8px 8px 0 0;">
          <h2 style="color:white;margin:0;">${cards.length === 0 ? "Missing Required Training — Action Required" : "Expired Cards &amp; Tickets — Action Required"}</h2>
          <p style="color:#fecaca;margin:4px 0 0;">${cards.length === 0 ? plural(missingSorted.length, "operative") : `${plural(operatives.length, "operative")} · ${plural(cards.length, "expired card")}`} · ${ukDate(today)}</p>
        </div>
        <div style="padding:24px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;">
          ${cards.length === 0 ? "" : `<p>The operatives below hold cards or tickets that have <strong>expired</strong> and need to upload an update of their cards.</p>
          <p style="padding:12px;background:#fff7ed;border:1px solid #fed7aa;border-radius:6px;color:#9a3412;"><strong>${escapeHtml(warning)}</strong></p>
          <table style="width:100%;border-collapse:collapse;margin-top:16px;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="${cell}text-align:left;">Card / Ticket</th>
                <th style="${cell}text-align:left;">Card / ID No.</th>
                <th style="${cell}text-align:left;">Expired On</th>
                <th style="${cell}text-align:left;">Overdue</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>`}
          ${missingHtml}
          <p style="margin-top:20px;">Once a renewed card is uploaded and the training matrix is updated, the operative drops off this list. If a groundworker has left the business, set them to <strong>Inactive</strong> in the Training Matrix and they will no longer be reported.</p>
          <p style="margin-top:28px;color:#6b7280;font-size:14px;">This is an automated daily alert from the ${companyName ? `${escapeHtml(companyName)} ` : ""}Training Matrix.</p>
        </div>
      </div>`;

  const textLines = operatives.map((list) => {
    const first = list[0];
    const details = [first.jobRole, first.phone].filter(Boolean).join(", ");
    const lines = list.map((card) => {
      const overdue = -daysBetween(today, card.expiryDate);
      return `  - ${card.certificationName}${card.cardNumber ? ` (No. ${card.cardNumber})` : ""} — expired ${ukDate(card.expiryDate)}, ${plural(overdue, "day")} overdue`;
    });
    return `${first.employeeName}${details ? ` (${details})` : ""}\n${lines.join("\n")}`;
  });
  const text = [
    cards.length === 0 ? `MISSING REQUIRED TRAINING — ACTION REQUIRED (${ukDate(today)})` : `EXPIRED CARDS & TICKETS — ACTION REQUIRED (${ukDate(today)})`,
    ...(cards.length === 0 ? [] : [
      "",
      "The operatives below hold cards or tickets that have expired and need to upload an update of their cards.",
      warning,
      "",
      textLines.join("\n\n"),
    ]),
    missingText,
    "",
    "If a groundworker has left the business, set them to Inactive in the Training Matrix and they will no longer be reported.",
  ].join("\n");

  return { subject, html, text, operativeCount: operatives.length, cardCount: cards.length, missingOperativeCount: missingSorted.length };
}
