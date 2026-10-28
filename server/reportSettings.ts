import { storage } from "./storage";
import {
  DEFAULT_REPORT_SETTINGS,
  REPORT_KEYS,
  reportConfigSchema,
  type ReportConfig,
  type ReportKey,
  type ReportSettings,
} from "@shared/schema";

const settingKey = (key: ReportKey) => `report:${key}`;

export async function getReportConfig(key: ReportKey): Promise<ReportConfig> {
  const stored = await storage.getAppSetting(settingKey(key));
  const parsed = reportConfigSchema.safeParse(stored);
  return parsed.success ? parsed.data : DEFAULT_REPORT_SETTINGS[key];
}

export async function getReportSettings(): Promise<ReportSettings> {
  const entries = await Promise.all(REPORT_KEYS.map(async k => [k, await getReportConfig(k)] as const));
  return Object.fromEntries(entries) as ReportSettings;
}

export async function saveReportSettings(settings: ReportSettings, updatedBy?: string): Promise<void> {
  await Promise.all(REPORT_KEYS.map(k => storage.setAppSetting(settingKey(k), settings[k], updatedBy)));
}

/** De-duplicated, lower-cased recipient list: active users in the chosen roles plus the extra addresses. */
export async function resolveReportRecipients(config: ReportConfig): Promise<string[]> {
  const byRole = await Promise.all(config.roles.map(role => storage.getUsersByRole(role)));
  const emails = [...byRole.flat().map(u => u.email), ...config.extraEmails]
    .map(e => e?.trim().toLowerCase())
    .filter(Boolean) as string[];
  return Array.from(new Set(emails));
}
