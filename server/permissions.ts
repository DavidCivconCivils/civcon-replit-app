import type { NextFunction, Request, Response } from "express";
import { PERMISSIONS, resolveRolePermissions, isKnownPermission, isDeveloper } from "@shared/permissions";
import { storage } from "./storage";

// Overrides rarely change, so they are cached. A save invalidates this instance immediately;
// other instances pick the change up when the TTL expires.
const CACHE_TTL_MS = 30_000;

type OverrideMap = Map<string, Map<string, boolean>>; // role -> permission -> granted

let cache: { loadedAt: number; overrides: OverrideMap; resolved: Map<string, Set<string>> } | null = null;
let inFlight: Promise<void> | null = null;

async function refresh(): Promise<void> {
  try {
    const rows = await storage.getRolePermissionOverrides();
    const overrides: OverrideMap = new Map();
    for (const row of rows) {
      if (!isKnownPermission(row.permission)) continue; // ignore keys that no longer exist
      if (!overrides.has(row.role)) overrides.set(row.role, new Map());
      overrides.get(row.role)!.set(row.permission, row.granted);
    }
    cache = { loadedAt: Date.now(), overrides, resolved: new Map() };
  } catch (error) {
    // Table missing or database unavailable: keep serving the last good cache, else the defaults.
    console.error("Failed to load role permission overrides, using " + (cache ? "cached values" : "defaults") + ":", error);
    cache = cache
      ? { ...cache, loadedAt: Date.now() }
      : { loadedAt: Date.now(), overrides: new Map(), resolved: new Map() };
  }
}

async function ensureFresh(): Promise<NonNullable<typeof cache>> {
  if (!cache || Date.now() - cache.loadedAt > CACHE_TTL_MS) {
    inFlight ??= refresh().finally(() => {
      inFlight = null;
    });
    await inFlight;
  }
  return cache!;
}

/** Drop the cache so the next check re-reads the database (call after any permission change). */
export function invalidatePermissionCache(): void {
  cache = null;
}

export async function getOverrides(): Promise<OverrideMap> {
  return (await ensureFresh()).overrides;
}

/** The full set of permission keys a role currently holds. */
export async function getPermissionsForRole(role: string | null | undefined): Promise<Set<string>> {
  if (!role) return new Set();
  const state = await ensureFresh();
  let set = state.resolved.get(role);
  if (!set) {
    set = resolveRolePermissions(role, state.overrides.get(role) ?? new Map());
    state.resolved.set(role, set);
  }
  return set;
}

export async function can(user: { role?: string | null } | null | undefined, key: string): Promise<boolean> {
  if (!user?.role) return false;
  if (!isKnownPermission(key)) {
    console.error(`Unknown permission key checked: ${key}`);
    return false;
  }
  return (await getPermissionsForRole(user.role)).has(key);
}

/** True if the user holds at least one of the permissions. */
export async function canAny(user: { role?: string | null } | null | undefined, keys: string[]): Promise<boolean> {
  for (const key of keys) {
    if (await can(user, key)) return true;
  }
  return false;
}

/**
 * The active users holding at least one of the permissions. Developers are left out: they
 * bypass every check but aren't the staff who do the work, so are never picked for it.
 */
export async function activeUsersWithPermission<T extends { role: string; isActive: boolean }>(
  candidates: T[],
  keys: string[],
): Promise<T[]> {
  const holders: T[] = [];
  for (const user of candidates) {
    if (user.isActive && !isDeveloper(user.role) && (await canAny(user, keys))) holders.push(user);
  }
  return holders;
}

/** Express middleware: 403 unless the signed-in user holds the permission. */
export function requirePermission(key: string, message = "Access denied") {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (await can((req as any).user, key)) return next();
      return res.status(403).json({ message });
    } catch (error) {
      console.error("Permission check failed:", error);
      return res.status(500).json({ message: "Permission check failed" });
    }
  };
}

/** Express middleware: 403 unless the signed-in user holds at least one of the permissions. */
export function requireAnyPermission(...keys: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (await canAny((req as any).user, keys)) return next();
      return res.status(403).json({ message: "Access denied" });
    } catch (error) {
      console.error("Permission check failed:", error);
      return res.status(500).json({ message: "Permission check failed" });
    }
  };
}

export const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

/** A requisition is visible to whoever raised it and to anyone who can view all requisitions. */
export async function canViewRequisition(user: { role?: string | null } | null | undefined, isOwner: boolean): Promise<boolean> {
  return isOwner || (await can(user, "requisitions.view_all"));
}

/** A purchase order is visible to whoever raised its requisition and to anyone who can view all purchase orders. */
export async function canViewPurchaseOrder(user: { role?: string | null } | null | undefined, isOwner: boolean): Promise<boolean> {
  return isOwner || (await can(user, "purchase_orders.view"));
}
