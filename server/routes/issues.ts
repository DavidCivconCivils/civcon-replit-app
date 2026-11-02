// "Report issue": anyone signed in can email a problem straight to the developers.
import { type Express } from "express";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import { isAuthenticated } from "../auth";
import { requirePermission } from "../permissions";
import { storage } from "../storage";
import { sendEmail } from "../email";
import { escapeHtml } from "../htmlEscape";
import { isValidEmail } from "../emailQueuePolicy";
import { isDeveloper } from "@shared/permissions";
import { companyName } from "./shared";

export const ISSUE_CATEGORIES = ["bug", "data", "access", "suggestion", "other"] as const;

const issueReportSchema = z.object({
  category: z.enum(ISSUE_CATEGORIES).default("bug"),
  summary: z.string().trim().min(3, "Add a short summary").max(200),
  description: z.string().trim().min(5, "Describe what happened").max(5000),
  pageUrl: z.string().trim().max(500).optional(),
});

// A few reports per user per hour is plenty; this stops an accidental flood of emails.
const REPORTS_PER_HOUR = 10;
const recentReports = new Map<string, number[]>();

function underRateLimit(userId: string): boolean {
  const now = Date.now();
  const recent = (recentReports.get(userId) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  if (recent.length >= REPORTS_PER_HOUR) {
    recentReports.set(userId, recent);
    return false;
  }
  recent.push(now);
  recentReports.set(userId, recent);
  return true;
}

/** Where reports go: every active Developer user, plus DEVELOPER_EMAIL (comma-separated) if set. */
export async function developerEmails(): Promise<string[]> {
  const fromUsers = (await storage.getUsers())
    .filter((u) => isDeveloper(u.role) && u.isActive !== false && u.email)
    .map((u) => u.email);
  const fromEnv = (process.env.DEVELOPER_EMAIL ?? "").split(",").map((e) => e.trim());
  const unique = new Map<string, string>();
  for (const email of [...fromUsers, ...fromEnv]) {
    if (email && isValidEmail(email)) unique.set(email.toLowerCase(), email);
  }
  return Array.from(unique.values());
}

export function registerIssueRoutes(app: Express) {
  app.post("/api/issues/report", isAuthenticated, requirePermission("issues.report"), async (req: any, res) => {
    try {
      const parsed = issueReportSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: fromZodError(parsed.error).message });
      }
      if (!underRateLimit(req.user.id)) {
        return res.status(429).json({ message: "You've sent a lot of reports recently. Please try again later." });
      }

      const recipients = await developerEmails();
      if (recipients.length === 0) {
        console.error("Issue report could not be sent: no Developer user or DEVELOPER_EMAIL is set up");
        return res.status(503).json({ message: "No developer is set up to receive reports yet. Please tell an administrator." });
      }

      const { category, summary, description, pageUrl } = parsed.data;
      const reporterName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;
      const company = await companyName();
      const userAgent = String(req.get("user-agent") ?? "").slice(0, 300);
      const reportedAt = new Date().toLocaleString("en-GB", { timeZone: "Europe/London" });
      const details: [string, string][] = [
        ["Category", category],
        ["Reported by", `${reporterName} <${req.user.email}> (${req.user.role})`],
        ["Company", company],
        ["Page", pageUrl || "Not given"],
        ["When", reportedAt],
        ["Browser", userAgent || "Unknown"],
      ];

      const result = await sendEmail({
        to: recipients.join(", "),
        subject: `[Issue report] ${summary}`,
        text: `${summary}\n\n${description}\n\n${details.map(([k, v]) => `${k}: ${v}`).join("\n")}`,
        html: `
          <h2>${escapeHtml(summary)}</h2>
          <p style="white-space:pre-wrap">${escapeHtml(description)}</p>
          <table cellpadding="4" style="border-collapse:collapse;font-size:13px;color:#555">
            ${details.map(([k, v]) => `<tr><td><strong>${escapeHtml(k)}</strong></td><td>${escapeHtml(v)}</td></tr>`).join("")}
          </table>
        `,
        emailType: "issue_report",
        createdBy: req.user.id,
      });
      if (!result.success) {
        return res.status(500).json({ message: "Your report couldn't be sent. Please try again." });
      }
      res.json({ message: "Thanks — your report has been sent to the developers." });
    } catch (error) {
      console.error("Error sending issue report:", error);
      res.status(500).json({ message: "Your report couldn't be sent. Please try again." });
    }
  });
}
