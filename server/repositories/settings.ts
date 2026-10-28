// Password reset tokens, role permission overrides, company details (Settings) and
// QuickBooks tokens.
import { passwordResetTokens, rolePermissions, quickbooksTokens } from "@shared/schema";
import type { User, Company, RolePermission, CompanySettings, CompanySettingsUpdate } from "@shared/schema";
import { txDb as db, inTransaction } from "../dbTransaction";
import { eq, and, gt, isNull } from "drizzle-orm";
import { currentCompanyId as cid } from "../companyContext";
import { getCompany, updateCompany } from "../companies";
import { ComplianceStorage } from "./compliance";
import type { QuickBooksTokenInput } from "./types";

function toCompanySettings(company: Company): CompanySettings {
  return {
    id: company.id,
    companyName: company.name,
    registeredAddress: company.address ?? '',
    phone: company.phone ?? '',
    email: company.email ?? '',
    invoiceEmail: company.accountsEmail ?? '',
    termsUrl: company.termsUrl,
    logoFile: company.logoFile,
    updatedAt: company.updatedAt,
    updatedByName: company.updatedByName,
  };
}

export class SettingsStorage extends ComplianceStorage {
  // Emails are matched case-insensitively everywhere; kept for the password reset flow.
  async getUserByEmailCaseInsensitive(email: string): Promise<User | undefined> {
    return this.getUserByEmail(email);
  }

  // Password reset tokens (self-service)
  async createPasswordResetToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    // Invalidate any outstanding tokens for this user, then store the new one
    await inTransaction(async () => {
      await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));
      await db.insert(passwordResetTokens).values({ userId, tokenHash, expiresAt });
    });
  }

  async getPasswordResetToken(tokenHash: string): Promise<typeof passwordResetTokens.$inferSelect | undefined> {
    const [row] = await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.tokenHash, tokenHash)).limit(1);
    return row;
  }

  // Marks an unused, unexpired token as used and returns it; undefined if there is none.
  async consumePasswordResetToken(tokenHash: string): Promise<typeof passwordResetTokens.$inferSelect | undefined> {
    const [row] = await db.update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, new Date()),
      ))
      .returning();
    return row;
  }

  async markPasswordResetTokenUsed(id: number): Promise<void> {
    await db.update(passwordResetTokens).set({ usedAt: new Date() }).where(eq(passwordResetTokens.id, id));
  }

  async deletePasswordResetTokensForUser(userId: string): Promise<void> {
    await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));
  }

  // Role permission overrides (defaults live in shared/permissions.ts)
  async getRolePermissionOverrides(): Promise<RolePermission[]> {
    return db.select().from(rolePermissions);
  }

  async setRolePermissions(changes: { role: string; permission: string; granted: boolean }[], updatedByName: string): Promise<void> {
    if (changes.length === 0) return;
    await inTransaction(async () => {
      for (const change of changes) {
        await db
          .insert(rolePermissions)
          .values({ ...change, updatedAt: new Date(), updatedByName })
          .onConflictDoUpdate({
            target: [rolePermissions.role, rolePermissions.permission],
            set: { granted: change.granted, updatedAt: new Date(), updatedByName },
          });
      }
    });
  }

  async resetRolePermissions(role: string): Promise<void> {
    await db.delete(rolePermissions).where(eq(rolePermissions.role, role));
  }

  // Company details (Settings > Company details) are the active company's record.
  async getCompanySettings(): Promise<CompanySettings> {
    const company = await getCompany(cid());
    if (!company) throw new Error('Active company not found');
    return toCompanySettings(company);
  }

  async updateCompanySettings(data: CompanySettingsUpdate, updatedByName: string): Promise<CompanySettings> {
    const company = await updateCompany(cid(), {
      name: data.companyName,
      address: data.registeredAddress,
      phone: data.phone || null,
      email: data.email || null,
      accountsEmail: data.invoiceEmail || null,
    }, updatedByName);
    if (!company) throw new Error('Active company not found');
    return toCompanySettings(company);
  }

  // QuickBooks token persistence: one connection per company.
  async getQuickBooksTokens(): Promise<typeof quickbooksTokens.$inferSelect | undefined> {
    const [row] = await db.select().from(quickbooksTokens).where(eq(quickbooksTokens.companyId, cid())).limit(1);
    return row;
  }

  async clearQuickBooksTokens(): Promise<void> {
    await db.delete(quickbooksTokens).where(eq(quickbooksTokens.companyId, cid()));
  }

  async saveQuickBooksTokens(tokens: QuickBooksTokenInput): Promise<{ id: number }[]> {
    // Replace this company's existing tokens.
    return inTransaction(async () => {
      await db.delete(quickbooksTokens).where(eq(quickbooksTokens.companyId, cid()));
      return db
        .insert(quickbooksTokens)
        .values({
          companyId: cid(),
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token,
          realmId: tokens.realmId,
          expiresAt: tokens.expires_at,
          updatedAt: new Date(),
        })
        .returning({ id: quickbooksTokens.id });
    });
  }

  async updateQuickBooksTokens(tokens: QuickBooksTokenInput): Promise<void> {
    await db
      .update(quickbooksTokens)
      .set({
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        realmId: tokens.realmId,
        expiresAt: tokens.expires_at,
        updatedAt: new Date(),
      })
      .where(and(eq(quickbooksTokens.realmId, tokens.realmId), eq(quickbooksTokens.companyId, cid())));
  }
}
