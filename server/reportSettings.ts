import { storage } from "./storage";
import { db } from "./db";
import { currentCompanyId } from "./companyContext";
import {
  DEFAULT_REPORT_SETTINGS,
  REPORT_KEYS,
  appSettings,
  reportConfigSchema,
  type ReportConfig,
  type ReportKey,
  type ReportSettings,
} from "@shared/schema";

const settingKey = (key: ReportKey) => `report:${key}`;

/**
 * Reads a stored report config. When it no longer matches the schema (e.g. after a
 * role is renamed), the valid stored fields are kept and only the unreadable ones fall
 * back to the defaults, so a report a company switched off stays off.
 */
export function mergeReportConfig(stored: unknown, defaults: ReportConfig): ReportConfig {
  const parsed = reportConfigSchema.safeParse(stored);
  if (parsed.success) return parsed.data;
  if (!stored || typeof stored !== "object") return defaults;

  const value = stored as Record<string, unknown>;
  const { roles, extraEmails } = reportConfigSchema.shape;
  const validItems = <T>(list: unknown, item: { safeParse(v: unknown): { success: true; data: T } | { success: false } }) =>
    Array.isArray(list)
      ? list.flatMap(v => {
          const r = item.safeParse(v);
          return r.success ? [r.data] : [];
        })
      : null;

  const enabled = value.enabled === true || value.enabled === "true"
    ? true
    : value.enabled === false || value.enabled === "false"
      ? false
      : defaults.enabled;
  return {
    enabled,
    roles: validItems(value.roles, roles.element) ?? defaults.roles,
    extraEmails: (validItems(value.extraEmails, extraEmails.element) ?? defaults.extraEmails).slice(0, 50),
  };
}

export async function getReportConfig(key: ReportKey): Promise<ReportConfig> {
  const stored = await storage.getAppSetting(settingKey(key));
  if (stored === undefined) return DEFAULT_REPORT_SETTINGS[key];
  const config = mergeReportConfig(stored, DEFAULT_REPORT_SETTINGS[key]);
  if (!reportConfigSchema.safeParse(stored).success) {
    console.warn(`[Report settings] Stored ${key} settings were partly invalid; kept the valid values.`);
  }
  return config;
}

export async function getReportSettings(): Promise<ReportSettings> {
  const entries = await Promise.all(REPORT_KEYS.map(async k => [k, await getReportConfig(k)] as const));
  return Object.fromEntries(entries) as ReportSettings;
}

/** Saves every report's settings together, so a failure can't leave them half-updated. */
export async function saveReportSettings(settings: ReportSettings, updatedBy?: string): Promise<void> {
  const companyId = currentCompanyId();
  await db.transaction(async (tx) => {
    for (const k of REPORT_KEYS) {
      const value = settings[k];
      await tx.insert(appSettings)
        .values({ companyId, key: settingKey(k), value, updatedBy: updatedBy ?? null })
        .onConflictDoUpdate({
          target: [appSettings.companyId, appSettings.key],
          set: { value, updatedBy: updatedBy ?? null, updatedAt: new Date() },
        });
    }
  });
}

/** De-duplicated, lower-cased recipient list: active users in the chosen roles plus the extra addresses. */
export async function resolveReportRecipients(config: ReportConfig): Promise<string[]> {
  const byRole = await Promise.all(config.roles.map(role => storage.getUsersByRole(role)));
  const emails = [...byRole.flat().map(u => u.email), ...config.extraEmails]
    .map(e => e?.trim().toLowerCase())
    .filter(Boolean) as string[];
  return Array.from(new Set(emails));
}
