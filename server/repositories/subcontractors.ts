// Subcontractors and their certifications.
import { subcontractors, subcontractorCertifications, requisitions } from "@shared/schema";
import type { Subcontractor, SubcontractorCertification, InsertSubcontractor, InsertSubcontractorCertification } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, and, inArray } from "drizzle-orm";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { companySubcontractorIds, NotInCompanyError, ukDate, InUseError } from "./common";
import { UserStorage } from "./users";

export class SubcontractorStorage extends UserStorage {
  // Subcontractor operations
  async getSubcontractors(): Promise<Subcontractor[]> {
    return await db.select().from(subcontractors).where(eq(subcontractors.companyId, cid())).orderBy(subcontractors.name);
  }

  async getSubcontractor(id: number): Promise<Subcontractor | undefined> {
    const [subcontractor] = await db.select().from(subcontractors).where(and(eq(subcontractors.id, id), eq(subcontractors.companyId, cid())));
    return subcontractor || undefined;
  }

  async createSubcontractor(subcontractorData: InsertSubcontractor): Promise<Subcontractor> {
    const [subcontractor] = await db
      .insert(subcontractors)
      .values({ ...withoutCompany(subcontractorData), companyId: cid() })
      .returning();
    return subcontractor;
  }

  async updateSubcontractor(id: number, subcontractorData: Partial<InsertSubcontractor>): Promise<Subcontractor | undefined> {
    const [subcontractor] = await db
      .update(subcontractors)
      .set({ ...withoutCompany(subcontractorData), updatedAt: new Date() })
      .where(and(eq(subcontractors.id, id), eq(subcontractors.companyId, cid())))
      .returning();
    return subcontractor || undefined;
  }

  async deleteSubcontractor(id: number): Promise<boolean> {
    const [used] = await db.select({ id: requisitions.id }).from(requisitions).where(eq(requisitions.subcontractorId, id)).limit(1);
    if (used) throw new InUseError("This subcontractor has requisitions on record, so it can't be deleted. Mark it inactive instead.");
    const result = await db.delete(subcontractors).where(and(eq(subcontractors.id, id), eq(subcontractors.companyId, cid()))).returning();
    return result.length > 0;
  }

  // Subcontractor Certification operations
  async getSubcontractorCertifications(subcontractorId: number): Promise<SubcontractorCertification[]> {
    return await db
      .select()
      .from(subcontractorCertifications)
      .where(and(eq(subcontractorCertifications.subcontractorId, subcontractorId), inArray(subcontractorCertifications.subcontractorId, companySubcontractorIds())))
      .orderBy(subcontractorCertifications.expiryDate);
  }

  async createSubcontractorCertification(certificationData: InsertSubcontractorCertification): Promise<SubcontractorCertification> {
    if (!(await this.getSubcontractor(certificationData.subcontractorId))) {
      throw new NotInCompanyError('Subcontractor', certificationData.subcontractorId);
    }
    const [certification] = await db
      .insert(subcontractorCertifications)
      .values(certificationData)
      .returning();
    return certification;
  }

  async updateSubcontractorCertification(id: number, certificationData: Partial<InsertSubcontractorCertification>): Promise<SubcontractorCertification | undefined> {
    const [certification] = await db
      .update(subcontractorCertifications)
      .set({ ...certificationData, subcontractorId: undefined, updatedAt: new Date() })
      .where(and(eq(subcontractorCertifications.id, id), inArray(subcontractorCertifications.subcontractorId, companySubcontractorIds())))
      .returning();
    return certification || undefined;
  }

  async deleteSubcontractorCertification(id: number): Promise<boolean> {
    const result = await db.delete(subcontractorCertifications).where(and(eq(subcontractorCertifications.id, id), inArray(subcontractorCertifications.subcontractorId, companySubcontractorIds()))).returning();
    return result.length > 0;
  }

  async getSubcontractorComplianceStatus(id: number): Promise<{ compliant: boolean; issues: string[] }> {
    const subcontractor = await this.getSubcontractor(id);
    if (!subcontractor) {
      return { compliant: false, issues: ['Subcontractor not found'] };
    }

    // A policy or certificate is valid through the whole of its expiry day (UK time).
    const today = ukDate(new Date());
    const issues: string[] = [];
    const display = (d: string) => d.split('-').reverse().join('/');

    // An inactive subcontractor can't be ordered from, whatever its paperwork says.
    if (subcontractor.status !== 'active') {
      issues.push('Subcontractor is inactive');
    }

    const publicLiability = ukDate(subcontractor.publicLiabilityExpiryDate);
    if (publicLiability < today) {
      issues.push(`Public Liability Insurance expired on ${display(publicLiability)}`);
    }

    const employerLiability = ukDate(subcontractor.employerLiabilityExpiryDate);
    if (employerLiability < today) {
      issues.push(`Employer Liability Insurance expired on ${display(employerLiability)}`);
    }

    const certifications = await this.getSubcontractorCertifications(id);
    for (const cert of certifications) {
      if (!cert.expiryDate) continue;
      const expiry = ukDate(cert.expiryDate);
      if (expiry < today) {
        issues.push(`Certification "${cert.certificationName}" expired on ${display(expiry)}`);
      }
    }

    return { compliant: issues.length === 0, issues };
  }
}
