// Insurance documents.
import { insuranceDocuments } from "@shared/schema";
import type { InsuranceDocument, InsertInsuranceDocument } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, and, sql } from "drizzle-orm";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { VehicleStorage } from "./vehicles";

export class ComplianceStorage extends VehicleStorage {
  // Compliance - Insurance Documents
  async getInsuranceDocuments(): Promise<InsuranceDocument[]> {
    return db.select().from(insuranceDocuments).where(eq(insuranceDocuments.companyId, cid())).orderBy(insuranceDocuments.expiryDate);
  }

  async getInsuranceDocumentById(id: number): Promise<InsuranceDocument | undefined> {
    const [doc] = await db.select().from(insuranceDocuments).where(and(eq(insuranceDocuments.id, id), eq(insuranceDocuments.companyId, cid())));
    return doc;
  }

  async createInsuranceDocument(doc: InsertInsuranceDocument): Promise<InsuranceDocument> {
    const [created] = await db.insert(insuranceDocuments).values({ ...withoutCompany(doc), companyId: cid() }).returning();
    return created;
  }

  async updateInsuranceDocument(id: number, doc: Partial<InsertInsuranceDocument>): Promise<InsuranceDocument | undefined> {
    const [updated] = await db.update(insuranceDocuments)
      .set({ ...withoutCompany(doc), updatedAt: new Date() })
      .where(and(eq(insuranceDocuments.id, id), eq(insuranceDocuments.companyId, cid())))
      .returning();
    return updated;
  }

  async deleteInsuranceDocument(id: number): Promise<boolean> {
    const result = await db.delete(insuranceDocuments).where(and(eq(insuranceDocuments.id, id), eq(insuranceDocuments.companyId, cid())));
    return (result.rowCount ?? 0) > 0;
  }

  // Documents expiring within daysAhead (UK dates), including expired ones that
  // haven't been replaced by a later document of the same type.
  async getExpiringDocuments(daysAhead: number): Promise<InsuranceDocument[]> {
    const cutoff = sql`((now() AT TIME ZONE 'Europe/London')::date + ${daysAhead}::int)`;
    return db.select().from(insuranceDocuments)
      .where(and(
        eq(insuranceDocuments.companyId, cid()),
        sql`${insuranceDocuments.expiryDate} <= ${cutoff}`,
        sql`NOT EXISTS (
          SELECT 1 FROM ${insuranceDocuments} newer
          WHERE newer.company_id = ${insuranceDocuments.companyId}
            AND newer.type = ${insuranceDocuments.type}
            AND newer.expiry_date > ${insuranceDocuments.expiryDate}
            AND ${insuranceDocuments.expiryDate} < (now() AT TIME ZONE 'Europe/London')::date
        )`
      ))
      .orderBy(insuranceDocuments.expiryDate);
  }
}
