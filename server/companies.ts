import type { Express, Request, Response, NextFunction } from "express";
import { and, asc, eq, inArray } from "drizzle-orm";
import { fromZodError } from "zod-validation-error";
import { z } from "zod";
import { db } from "./db";
import {
  companies,
  userCompanies,
  users,
  insertCompanySchema,
  updateCompanySchema,
  type Company,
  type CompanySummary,
  type InsertCompany,
  type UpdateCompany,
} from "@shared/schema";
import { maybeCompanyId, runWithCompany } from "./companyContext";
import { can, activeUsersWithPermission } from "./permissions";
import { isDeveloper } from "@shared/permissions";

declare module "express-session" {
  interface SessionData {
    activeCompanyId?: number;
    issuedAt?: number; // when the user signed in, for the absolute session limit
  }
}

const summaryColumns = {
  id: companies.id,
  name: companies.name,
  code: companies.code,
  isActive: companies.isActive,
};

// ── Company details cache ───────────────────────────────────────────────────
// PDFs and emails read company details on every send; they change rarely.
const companyCache = new Map<number, { company: Company; at: number }>();
const COMPANY_CACHE_MS = 60_000;

export async function getCompany(id: number): Promise<Company | undefined> {
  const cached = companyCache.get(id);
  if (cached && Date.now() - cached.at < COMPANY_CACHE_MS) return cached.company;
  const [company] = await db.select().from(companies).where(eq(companies.id, id));
  if (company) companyCache.set(id, { company, at: Date.now() });
  return company;
}

// Details of the company the current request acts for (used for PDF/email branding).
export async function getCurrentCompany(): Promise<Company | undefined> {
  const id = maybeCompanyId();
  return id ? getCompany(id) : undefined;
}

export async function listCompanies(): Promise<Company[]> {
  return db.select().from(companies).orderBy(asc(companies.name));
}

export async function listActiveCompanySummaries(): Promise<CompanySummary[]> {
  return db.select(summaryColumns).from(companies)
    .where(eq(companies.isActive, true))
    .orderBy(asc(companies.name));
}

// The oldest active company; self-registered users are given access to it.
export async function getDefaultCompanyId(): Promise<number | undefined> {
  const [row] = await db.select({ id: companies.id }).from(companies)
    .where(eq(companies.isActive, true))
    .orderBy(asc(companies.id))
    .limit(1);
  return row?.id;
}

export async function createCompany(data: InsertCompany, creatorId: string): Promise<Company> {
  const [company] = await db.insert(companies).values({
    ...data,
    // New companies prefix their REQ/PO numbers so they never collide with another company's.
    numberPrefix: `${data.code}-`,
  }).returning();
  // Accounts staff are linked straight away: without a link they never see the company's orders.
  const staff = await activeUsersWithPermission(await listUserRoles(), COMPANY_STAFF_PERMISSIONS);
  const userIds = Array.from(new Set([creatorId, ...staff.map(u => u.id)]));
  await db.insert(userCompanies)
    .values(userIds.map(userId => ({ userId, companyId: company.id })))
    .onConflictDoNothing();
  return company;
}

// Whoever holds one of these needs access to every company's orders.
export const COMPANY_STAFF_PERMISSIONS = ["purchase_orders.create", "requisitions.approve_financial"];

async function listUserRoles() {
  return db.select({ id: users.id, role: users.role, isActive: users.isActive }).from(users);
}

export async function updateCompany(id: number, data: UpdateCompany, updatedByName?: string): Promise<Company | undefined> {
  const [company] = await db.update(companies)
    .set({ ...data, updatedAt: new Date(), ...(updatedByName ? { updatedByName } : {}) })
    .where(eq(companies.id, id))
    .returning();
  companyCache.delete(id);
  return company;
}

// ── Memberships ─────────────────────────────────────────────────────────────

// Active companies the user may work in, by name. Developers may work in every company.
// Pass the role when it's already known to save a lookup.
export async function getUserCompanySummaries(userId: string, role?: string | null): Promise<CompanySummary[]> {
  if (role === undefined) {
    const [row] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
    role = row?.role;
  }
  if (isDeveloper(role)) return listActiveCompanySummaries();
  return db.select(summaryColumns)
    .from(userCompanies)
    .innerJoin(companies, eq(companies.id, userCompanies.companyId))
    .where(and(eq(userCompanies.userId, userId), eq(companies.isActive, true)))
    .orderBy(asc(companies.name));
}

// Every company the user is linked to (including inactive ones), for admin screens.
export async function getAllUserCompanyIds(): Promise<Map<string, number[]>> {
  const rows = await db.select().from(userCompanies);
  const map = new Map<string, number[]>();
  for (const row of rows) {
    const list = map.get(row.userId) ?? [];
    list.push(row.companyId);
    map.set(row.userId, list);
  }
  return map;
}

export async function getCompanyUserIds(companyId: number): Promise<string[]> {
  const rows = await db.select({ userId: userCompanies.userId })
    .from(userCompanies)
    .where(eq(userCompanies.companyId, companyId));
  return rows.map(r => r.userId);
}

export async function addUserToCompany(userId: string, companyId: number): Promise<void> {
  await db.insert(userCompanies).values({ userId, companyId }).onConflictDoNothing();
}

// Replace a user's company access with exactly the given companies.
export async function setUserCompanies(userId: string, companyIds: number[]): Promise<void> {
  const unique = Array.from(new Set(companyIds));
  await db.transaction(async (tx) => {
    await tx.delete(userCompanies).where(eq(userCompanies.userId, userId));
    if (unique.length > 0) {
      await tx.insert(userCompanies).values(unique.map(companyId => ({ userId, companyId })));
    }
  });
}

// ── Request middleware ──────────────────────────────────────────────────────

// Endpoints a signed-in user can reach before (or without) a company being selected.
const COMPANY_OPTIONAL_PATHS = [
  "/api/user",
  "/api/logout",
  "/api/session/heartbeat",
  "/api/companies/mine",
  "/api/admin/companies",
  "/api/version",
  "/api/auth",
  "/api/permissions/me",
];

function isCompanyOptional(path: string): boolean {
  if (!path.startsWith("/api/")) return true;
  return COMPANY_OPTIONAL_PATHS.some(p => path === p || path.startsWith(p + "/"));
}

// Resolves the session's active company (falling back to the first company the
// user can access) and runs the rest of the request inside that company's context.
export async function companyContextMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!req.isAuthenticated?.() || !req.user) return next();
  try {
    const accessible = await getUserCompanySummaries((req.user as any).id, (req.user as any).role ?? null);
    let activeId = req.session.activeCompanyId;
    if (!activeId || !accessible.some(c => c.id === activeId)) {
      activeId = accessible[0]?.id;
      req.session.activeCompanyId = activeId;
    }
    (req as any).companyId = activeId;

    if (!activeId) {
      if (isCompanyOptional(req.path)) return next();
      return res.status(403).json({
        code: "NO_COMPANY_ACCESS",
        message: "Your account doesn't have access to any company. Please contact an administrator.",
      });
    }
    return runWithCompany(activeId, () => next());
  } catch (error) {
    return next(error);
  }
}

// ── Routes ──────────────────────────────────────────────────────────────────

async function requireAdmin(req: any, res: Response): Promise<boolean> {
  if (!(await can(req.user, "companies.manage"))) {
    res.status(403).json({ message: "Only admins can manage companies" });
    return false;
  }
  return true;
}

function parseId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function isUniqueViolation(error: unknown): boolean {
  return (error as any)?.code === "23505";
}

const setUserCompaniesSchema = z.object({
  companyIds: z.array(z.number().int().positive()).max(100),
});

export function registerCompanyRoutes(app: Express, isAuthenticated: any) {
  // Public: the login screen shows these so the user can pick where to sign in.
  app.get("/api/auth/companies", async (_req, res) => {
    try {
      const list = await listActiveCompanySummaries();
      res.json(list.map(c => ({ id: c.id, name: c.name })));
    } catch (error) {
      console.error("Error listing companies for login:", error);
      res.status(500).json({ message: "Failed to load companies" });
    }
  });

  app.get("/api/companies/mine", isAuthenticated, async (req: any, res) => {
    try {
      const list = await getUserCompanySummaries(req.user.id);
      const active = req.companyId ? await getCompany(req.companyId) : undefined;
      res.json({ companies: list, activeCompanyId: req.companyId ?? null, activeCompany: active ?? null });
    } catch (error) {
      console.error("Error listing user companies:", error);
      res.status(500).json({ message: "Failed to load companies" });
    }
  });

  app.post("/api/companies/switch", isAuthenticated, async (req: any, res) => {
    const companyId = Number(req.body?.companyId);
    if (!Number.isInteger(companyId) || companyId <= 0) {
      return res.status(400).json({ message: "A valid companyId is required" });
    }
    try {
      const list = await getUserCompanySummaries(req.user.id);
      const target = list.find(c => c.id === companyId);
      if (!target) return res.status(403).json({ message: "You don't have access to that company" });
      req.session.activeCompanyId = companyId;
      req.session.save((err: any) => {
        if (err) {
          console.error("Error saving session after company switch:", err);
          return res.status(500).json({ message: "Failed to switch company" });
        }
        res.json({ activeCompanyId: companyId, company: target });
      });
    } catch (error) {
      console.error("Error switching company:", error);
      res.status(500).json({ message: "Failed to switch company" });
    }
  });

  // ── Admin: companies ──
  app.get("/api/admin/companies", isAuthenticated, async (req: any, res) => {
    if (!(await requireAdmin(req, res))) return;
    try {
      const [list, memberships, userRoles] = await Promise.all([listCompanies(), getAllUserCompanyIds(), listUserRoles()]);
      // Admins hold every permission and are linked to what they create, so they would hide a company
      // with no accounts user.
      const raisers = await activeUsersWithPermission(userRoles.filter(u => u.role !== "admin"), ["purchase_orders.create"]);
      const covered = new Set(raisers.flatMap(u => memberships.get(u.id) ?? []));
      const counts = new Map<number, number>();
      memberships.forEach(ids => ids.forEach(id => counts.set(id, (counts.get(id) ?? 0) + 1)));
      res.json(list.map(c => ({ ...c, memberCount: counts.get(c.id) ?? 0, hasPoRaiser: covered.has(c.id) })));
    } catch (error) {
      console.error("Error listing companies:", error);
      res.status(500).json({ message: "Failed to load companies" });
    }
  });

  app.post("/api/admin/companies", isAuthenticated, async (req: any, res) => {
    if (!(await requireAdmin(req, res))) return;
    const parsed = insertCompanySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: fromZodError(parsed.error).message });
    try {
      const company = await createCompany(parsed.data, req.user.id);
      res.status(201).json(company);
    } catch (error) {
      if (isUniqueViolation(error)) {
        return res.status(409).json({ message: "A company with that name or code already exists" });
      }
      console.error("Error creating company:", error);
      res.status(500).json({ message: "Failed to create company" });
    }
  });

  app.patch("/api/admin/companies/:id", isAuthenticated, async (req: any, res) => {
    if (!(await requireAdmin(req, res))) return;
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid company id" });
    const parsed = updateCompanySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: fromZodError(parsed.error).message });
    try {
      if (parsed.data.isActive === false) {
        const active = await listActiveCompanySummaries();
        if (active.length === 1 && active[0].id === id) {
          return res.status(400).json({ message: "At least one company must stay active" });
        }
      }
      const company = await updateCompany(id, parsed.data);
      if (!company) return res.status(404).json({ message: "Company not found" });
      res.json(company);
    } catch (error) {
      if (isUniqueViolation(error)) {
        return res.status(409).json({ message: "A company with that name already exists" });
      }
      console.error("Error updating company:", error);
      res.status(500).json({ message: "Failed to update company" });
    }
  });

  // Sends a test email from the company's sender mailbox to the signed-in admin, so a missing
  // "Send As" permission shows up here rather than on a supplier's PO.
  app.post("/api/admin/companies/:id/test-email", isAuthenticated, async (req: any, res) => {
    if (!(await requireAdmin(req, res))) return;
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid company id" });
    if (!(await getCompany(id))) return res.status(404).json({ message: "Company not found" });
    try {
      const { emailQueueService } = await import("./emailQueue");
      const result = await emailQueueService.sendSenderTest(id, req.user.email);
      if (!result.success) {
        return res.status(502).json({ message: `Sending from ${result.from ?? "this mailbox"} failed: ${result.error}`, from: result.from });
      }
      const message = result.usesDefault
        ? `This company has no "Send emails from" saved, so the test was sent from the default sender (${result.from}). Enter the shared mailbox, save, then test again.`
        : `Test email sent from ${result.from} to ${req.user.email}.`;
      res.json({ message, from: result.from, usesDefault: result.usesDefault });
    } catch (error) {
      console.error("Error sending company test email:", error);
      res.status(500).json({ message: "Failed to send test email" });
    }
  });

  // ── Admin: memberships ──
  app.get("/api/admin/companies/:id/members", isAuthenticated, async (req: any, res) => {
    if (!(await requireAdmin(req, res))) return;
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid company id" });
    try {
      const ids = await getCompanyUserIds(id);
      const members = ids.length === 0 ? [] : await db.select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        isActive: users.isActive,
      }).from(users).where(inArray(users.id, ids)).orderBy(asc(users.firstName), asc(users.lastName));
      res.json(members);
    } catch (error) {
      console.error("Error listing company members:", error);
      res.status(500).json({ message: "Failed to load company members" });
    }
  });

  app.put("/api/admin/users/:userId/companies", isAuthenticated, async (req: any, res) => {
    if (!(await requireAdmin(req, res))) return;
    const parsed = setUserCompaniesSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: fromZodError(parsed.error).message });
    const { userId } = req.params;
    try {
      const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
      if (!user) return res.status(404).json({ message: "User not found" });
      if (userId === req.user.id && parsed.data.companyIds.length === 0) {
        return res.status(400).json({ message: "You can't remove your own access to every company" });
      }
      if (parsed.data.companyIds.length > 0) {
        const known = await db.select({ id: companies.id }).from(companies)
          .where(inArray(companies.id, parsed.data.companyIds));
        if (known.length !== new Set(parsed.data.companyIds).size) {
          return res.status(400).json({ message: "One or more companies don't exist" });
        }
      }
      await setUserCompanies(userId, parsed.data.companyIds);
      res.json({ userId, companyIds: parsed.data.companyIds });
    } catch (error) {
      console.error("Error updating user companies:", error);
      res.status(500).json({ message: "Failed to update company access" });
    }
  });
}
