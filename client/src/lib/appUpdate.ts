// Pure decisions behind the update prompts (see hooks/useAppUpdates.ts), kept free of browser
// globals so they can be tested.

export type VersionResponse = {
  buildId?: string | null;
  forceUpdate?: { at: string; byName: string } | null;
  forceUpdateWarningSeconds?: number;
  /** The server's clock, so tabs can correct for a device clock that is off. */
  serverTime?: string;
};

/** A forced update older than this is ignored (any tab that old has updated since). */
export const FORCE_UPDATE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const NO_BUILD = new Set(["", "dev", "unknown"]);

/** Whether the server is running a different, real build from the one this tab loaded. */
export function isNewBuildLive(clientBuildId: string, serverBuildId: string | null | undefined): boolean {
  if (!serverBuildId || NO_BUILD.has(clientBuildId) || NO_BUILD.has(serverBuildId)) return false;
  return serverBuildId !== clientBuildId;
}

/**
 * When this tab must reload because of a forced update: only tabs opened before it was forced,
 * after the warning. Null when no forced update applies.
 */
export function forcedReloadAt(loadedAt: number, version: VersionResponse, now: number, handledAt?: string | null): number | null {
  if (!version.forceUpdate?.at || handledAt === version.forceUpdate.at) return null;
  const forcedAtServer = Date.parse(version.forceUpdate.at);
  if (Number.isNaN(forcedAtServer)) return null;
  // The forced time is on the server's clock; correct for a device clock that is ahead or behind.
  const server = version.serverTime ? Date.parse(version.serverTime) : NaN;
  const skew = Number.isNaN(server) ? 0 : server - now;
  if (forcedAtServer <= loadedAt + skew || now + skew - forcedAtServer > FORCE_UPDATE_MAX_AGE_MS) return null;
  const warningMs = Math.max(10, version.forceUpdateWarningSeconds ?? 60) * 1000;
  // A tab that only hears late (asleep, offline) still gets the full warning.
  return Math.max(forcedAtServer - skew, now) + warningMs;
}

/** Pages where someone is probably typing something they'd lose on a reload. */
export function looksLikeAForm(pathname: string): boolean {
  return /\/(new|create|edit)(\/|$)|\/emergency/i.test(pathname);
}

/** Messages browsers give when a page's code was replaced by a newer build. */
export function isStaleCodeError(message: string | undefined): boolean {
  return !!message && /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(message);
}
