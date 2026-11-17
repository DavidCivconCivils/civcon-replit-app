// Training matrix: job roles, employees, certification types and certificates.
import { jobRoles, employees, certificationTypes, employeeCertifications } from "@shared/schema";
import type { JobRole, Employee, EmployeeWithDetails, CertificationType, EmployeeCertification, InsertJobRole, InsertEmployee, InsertCertificationType, InsertEmployeeCertification } from "@shared/schema";
import { txDb as db, inTransaction, advisoryLock } from "../dbTransaction";
import { eq, and, desc, sql, inArray } from "drizzle-orm";
import ErrorLogger from "../errorLogger";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { companyEmployeeIds, NotInCompanyError, InUseError } from "./common";
import { storedCertStatusFor } from "@shared/expiry";
import { LogStorage } from "./logs";

export class TrainingStorage extends LogStorage {
  async getJobRoles(): Promise<JobRole[]> {
    try {
      return await db.select().from(jobRoles).orderBy(jobRoles.name);
    } catch (error) {
      await ErrorLogger.logDatabaseError('getJobRoles', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async createJobRole(jobRoleData: InsertJobRole): Promise<JobRole> {
    try {
      const [jobRole] = await db.insert(jobRoles).values(jobRoleData).returning();
      return jobRole;
    } catch (error) {
      await ErrorLogger.logDatabaseError('createJobRole', error instanceof Error ? error : new Error(String(error)), undefined, undefined, jobRoleData);
      throw error;
    }
  }

  async getEmployees(): Promise<EmployeeWithDetails[]> {
    try {
      const result = await db
        .select({
          id: employees.id,
          employeeNumber: sql<string>`'EMP-' || LPAD(${employees.id}::text, 4, '0')`,
          firstName: employees.firstName,
          lastName: employees.lastName,
          email: employees.email,
          phone: employees.phone,
          role: jobRoles.name,
          department: employees.department,
          startDate: employees.startDate,
          status: employees.status,
        })
        .from(employees)
        .leftJoin(jobRoles, eq(employees.jobRoleId, jobRoles.id))
        .where(eq(employees.companyId, cid()))
        .orderBy(employees.lastName, employees.firstName);
      return result as EmployeeWithDetails[];
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmployees', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getEmployee(id: number): Promise<EmployeeWithDetails | undefined> {
    try {
      const [employee] = await db
        .select({
          id: employees.id,
          employeeNumber: sql<string>`'EMP-' || LPAD(${employees.id}::text, 4, '0')`,
          firstName: employees.firstName,
          lastName: employees.lastName,
          email: employees.email,
          phone: employees.phone,
          role: jobRoles.name,
          department: employees.department,
          startDate: employees.startDate,
          status: employees.status,
        })
        .from(employees)
        .leftJoin(jobRoles, eq(employees.jobRoleId, jobRoles.id))
        .where(and(eq(employees.id, id), eq(employees.companyId, cid())));
      return employee as EmployeeWithDetails | undefined;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmployee', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
      throw error;
    }
  }

  async createEmployee(employeeData: InsertEmployee): Promise<Employee> {
    try {
      const [employee] = await db.insert(employees).values({ ...withoutCompany(employeeData), companyId: cid() }).returning();
      return employee;
    } catch (error) {
      await ErrorLogger.logDatabaseError('createEmployee', error instanceof Error ? error : new Error(String(error)), undefined, undefined, employeeData);
      throw error;
    }
  }

  async deactivateEmployeesForUser(userId: string): Promise<number> {
    // A login account can exist in several companies, so this is deliberately not company-scoped.
    const rows = await db
      .update(employees)
      .set({ status: 'inactive', updatedAt: new Date() })
      .where(and(eq(employees.userId, userId), eq(employees.status, 'active')))
      .returning({ id: employees.id });
    return rows.length;
  }

  async updateEmployee(id: number, employeeData: Partial<InsertEmployee>): Promise<Employee | undefined> {
    try {
      const [employee] = await db
        .update(employees)
        .set({ ...withoutCompany(employeeData), updatedAt: new Date() })
        .where(and(eq(employees.id, id), eq(employees.companyId, cid())))
        .returning();
      return employee;
    } catch (error) {
      await ErrorLogger.logDatabaseError('updateEmployee', error instanceof Error ? error : new Error(String(error)), undefined, String(id), employeeData);
      throw error;
    }
  }

  async deleteEmployee(id: number): Promise<boolean> {
    try {
      if (!(await this.getEmployee(id))) return false;
      await inTransaction(async () => {
        await db.delete(employeeCertifications).where(eq(employeeCertifications.employeeId, id));
        await db.delete(employees).where(and(eq(employees.id, id), eq(employees.companyId, cid())));
      });
      return true;
    } catch (error) {
      await ErrorLogger.logDatabaseError('deleteEmployee', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
      throw error;
    }
  }

  async getCertificationTypes(): Promise<CertificationType[]> {
    try {
      return await db.select().from(certificationTypes).orderBy(certificationTypes.sortOrder, certificationTypes.name);
    } catch (error) {
      await ErrorLogger.logDatabaseError('getCertificationTypes', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async findCertificationTypeByHierarchy(scheme: string, category: string, variant: string | null): Promise<CertificationType | undefined> {
    try {
      const conditions = [
        eq(certificationTypes.scheme, scheme),
        eq(certificationTypes.category, category)
      ];

      if (variant) {
        conditions.push(eq(certificationTypes.variant, variant));
      } else {
        conditions.push(sql`${certificationTypes.variant} IS NULL`);
      }

      const [certType] = await db
        .select()
        .from(certificationTypes)
        .where(and(...conditions));
      
      return certType;
    } catch (error) {
      await ErrorLogger.logDatabaseError('findCertificationTypeByHierarchy', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { scheme, category, variant });
      throw error;
    }
  }

  async createCertificationType(certTypeData: InsertCertificationType): Promise<CertificationType> {
    try {
      const [certType] = await db.insert(certificationTypes).values(certTypeData).returning();
      return certType;
    } catch (error) {
      await ErrorLogger.logDatabaseError('createCertificationType', error instanceof Error ? error : new Error(String(error)), undefined, undefined, certTypeData);
      throw error;
    }
  }

  // Certification types are shared by all companies, so one another company uses
  // can't be changed or removed from here.
  protected async certificationTypeUsedElsewhere(id: number): Promise<boolean> {
    const [usedElsewhere] = await db.select({ id: employeeCertifications.id })
      .from(employeeCertifications)
      .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
      .where(and(eq(employeeCertifications.certificationTypeId, id), sql`${employees.companyId} <> ${cid()}`))
      .limit(1);
    return !!usedElsewhere;
  }

  async updateCertificationType(id: number, certTypeData: Partial<InsertCertificationType>): Promise<CertificationType | undefined> {
    if (await this.certificationTypeUsedElsewhere(id)) {
      throw new InUseError('This certification type is also used by another company, so it can\'t be changed here. Create a new type instead.');
    }
    try {
      const [certType] = await db
        .update(certificationTypes)
        .set({ ...certTypeData, updatedAt: new Date() })
        .where(eq(certificationTypes.id, id))
        .returning();
      return certType;
    } catch (error) {
      await ErrorLogger.logDatabaseError('updateCertificationType', error instanceof Error ? error : new Error(String(error)), undefined, String(id), certTypeData);
      throw error;
    }
  }

  async deleteCertificationType(id: number): Promise<boolean> {
    try {
      if (await this.certificationTypeUsedElsewhere(id)) {
        throw new InUseError('This certification type is used by another company and cannot be deleted');
      }

      // The company's certificates of this type go with it.
      return await inTransaction(async () => {
        await db.delete(employeeCertifications).where(eq(employeeCertifications.certificationTypeId, id));
        const result = await db.delete(certificationTypes).where(eq(certificationTypes.id, id));
        return (result.rowCount ?? 0) > 0;
      });
    } catch (error) {
      await ErrorLogger.logDatabaseError('deleteCertificationType', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
      throw error;
    }
  }

  async getCertificationsByType(certificationTypeId: number): Promise<(EmployeeCertification & { employee: Employee })[]> {
    try {
      const results = await db
        .select()
        .from(employeeCertifications)
        .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
        .where(and(eq(employeeCertifications.certificationTypeId, certificationTypeId), eq(employees.companyId, cid())));
      
      return results.map(row => ({
        ...row.employee_certifications,
        employee: row.employees
      }));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getCertificationsByType', error instanceof Error ? error : new Error(String(error)), undefined, String(certificationTypeId));
      throw error;
    }
  }

  async getEmployeeCertifications(employeeId: number): Promise<EmployeeCertification[]> {
    try {
      return await db.select().from(employeeCertifications).where(and(eq(employeeCertifications.employeeId, employeeId), inArray(employeeCertifications.employeeId, companyEmployeeIds())));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmployeeCertifications', error instanceof Error ? error : new Error(String(error)), undefined, String(employeeId));
      throw error;
    }
  }

  async getAllEmployeeCertifications(): Promise<(EmployeeCertification & { employee: Employee; certificationType: CertificationType })[]> {
    try {
      const results = await db
        .select()
        .from(employeeCertifications)
        .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
        .leftJoin(certificationTypes, eq(employeeCertifications.certificationTypeId, certificationTypes.id))
        .where(eq(employees.companyId, cid()));

      return results.map(row => ({
        ...row.employee_certifications,
        employee: row.employees!,
        certificationType: row.certification_types!
      }));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getAllEmployeeCertifications', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  // Calendar-specific: only certifications for active employees (SQL-level filter)
  async getActiveEmployeeCertificationsForCalendar(): Promise<(EmployeeCertification & { employee: Employee; certificationType: CertificationType })[]> {
    try {
      const results = await db
        .select()
        .from(employeeCertifications)
        .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
        .leftJoin(certificationTypes, eq(employeeCertifications.certificationTypeId, certificationTypes.id))
        .where(
          and(
            eq(employees.status, 'active'),
            eq(employees.companyId, cid()),
            sql`${employeeCertifications.expiryDate} = (
              SELECT MAX(ec2.expiry_date)
              FROM employee_certifications ec2
              WHERE ec2.employee_id = ${employeeCertifications.employeeId}
                AND ec2.certification_type_id = ${employeeCertifications.certificationTypeId}
            )`
          )
        );

      return results.map(row => ({
        ...row.employee_certifications,
        employee: row.employees,
        certificationType: row.certification_types!
      }));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getActiveEmployeeCertificationsForCalendar', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async createEmployeeCertification(rawCertificationData: InsertEmployeeCertification): Promise<EmployeeCertification> {
    // Stored status vocabulary is fixed: revoked/suspended/pending are kept, the rest follows the expiry date.
    const certificationData = { ...rawCertificationData, status: storedCertStatusFor(rawCertificationData.expiryDate, rawCertificationData.status) };
    try {
      if (!(await this.getEmployee(certificationData.employeeId))) {
        throw new NotInCompanyError('Employee', certificationData.employeeId);
      }
      // The matrix holds one card per employee and type: adding a card again renews it.
      // Locked so two simultaneous adds can't create duplicates.
      return await inTransaction(async () => {
        await advisoryLock(`employee-cert:${certificationData.employeeId}:${certificationData.certificationTypeId}`);
        const existing = await db
          .select({ id: employeeCertifications.id })
          .from(employeeCertifications)
          .where(
            and(
              eq(employeeCertifications.employeeId, certificationData.employeeId),
              eq(employeeCertifications.certificationTypeId, certificationData.certificationTypeId)
            )
          )
          .orderBy(desc(employeeCertifications.expiryDate))
          .limit(1);

        if (existing.length > 0) {
          // Update existing row with new dates
          const [updated] = await db
            .update(employeeCertifications)
            .set({
              ...certificationData,
              updatedAt: new Date(),
            })
            .where(eq(employeeCertifications.id, existing[0].id))
            .returning();
          return updated;
        } else {
          const [created] = await db.insert(employeeCertifications).values(certificationData).returning();
          return created;
        }
      });
    } catch (error) {
      await ErrorLogger.logDatabaseError('createEmployeeCertification', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { employeeId: certificationData.employeeId, certificationTypeId: certificationData.certificationTypeId });
      throw error;
    }
  }

  async updateEmployeeCertification(id: number, rawCertificationData: Partial<InsertEmployeeCertification>): Promise<EmployeeCertification | undefined> {
    const certificationData = { ...rawCertificationData };
    try {
      if (certificationData.status !== undefined || certificationData.expiryDate !== undefined) {
        const [current] = await db
          .select({ expiryDate: employeeCertifications.expiryDate, status: employeeCertifications.status })
          .from(employeeCertifications)
          .where(and(eq(employeeCertifications.id, id), inArray(employeeCertifications.employeeId, companyEmployeeIds())));
        if (current) {
          certificationData.status = storedCertStatusFor(
            certificationData.expiryDate ?? current.expiryDate,
            certificationData.status ?? current.status,
          );
        }
      }
      const [certification] = await db
        .update(employeeCertifications)
        .set({ ...certificationData, employeeId: undefined, updatedAt: new Date() })
        .where(and(eq(employeeCertifications.id, id), inArray(employeeCertifications.employeeId, companyEmployeeIds())))
        .returning();
      return certification;
    } catch (error) {
      await ErrorLogger.logDatabaseError('updateEmployeeCertification', error instanceof Error ? error : new Error(String(error)), undefined, String(id), certificationData);
      throw error;
    }
  }

  async deleteEmployeeCertification(id: number): Promise<boolean> {
    try {
      const result = await db.delete(employeeCertifications).where(and(eq(employeeCertifications.id, id), inArray(employeeCertifications.employeeId, companyEmployeeIds())));
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      await ErrorLogger.logDatabaseError('deleteEmployeeCertification', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
      throw error;
    }
  }
}
