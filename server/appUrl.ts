// Public base URL of the app, used for links and the tracking pixel in emails.
const LEGACY_PRODUCTION_URL = "https://civcon-office.replit.app";

const trimSlash = (url: string) => url.replace(/\/+$/, "");
const withScheme = (host: string) => (/^https?:\/\//i.test(host) ? host : `https://${host}`);

export function getAppBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.APP_URL?.trim() || env.BASE_URL?.trim();
  if (explicit) return trimSlash(withScheme(explicit));

  const replitDomain = env.REPLIT_DOMAINS?.split(",").map((d) => d.trim()).find(Boolean);
  if (replitDomain) return trimSlash(withScheme(replitDomain));

  if (env.REPLIT_DEV_DOMAIN?.trim()) return trimSlash(withScheme(env.REPLIT_DEV_DOMAIN.trim()));
  if (env.NODE_ENV === "production") return LEGACY_PRODUCTION_URL;
  return "http://localhost:5000";
}

/** Base URL for the open-tracking pixel; TRACKING_BASE_URL overrides the app URL. */
export function getTrackingBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const override = env.TRACKING_BASE_URL?.trim();
  return override ? trimSlash(withScheme(override)) : getAppBaseUrl(env);
}
