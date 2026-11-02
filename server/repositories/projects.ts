// Projects, delivery addresses and preferred-supplier links.
import { projects, projectDeliveryAddresses, suppliers, requisitions, projectPreferredSuppliers, emergencyPos } from "@shared/schema";
import type { Project, ProjectDeliveryAddress, Supplier, ProjectPreferredSuppliers, InsertProject, InsertProjectDeliveryAddress, InsertProjectPreferredSuppliers } from "@shared/schema";
import { txDb as db, inTransaction, advisoryLock } from "../dbTransaction";
import { eq, and, desc, sql, inArray } from "drizzle-orm";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { companyProjectIds, NotInCompanyError, InUseError } from "./common";
import { SupplierStorage } from "./suppliers";

export class ProjectStorage extends SupplierStorage {
  // Project operations
  async getProjects(): Promise<Project[]> {
    // Sort numerically by project (contract) number so 2 comes before 10; non-numeric
    // contract numbers fall to the end, then sort alphabetically.
    return db.select().from(projects)
      .where(eq(projects.companyId, cid()))
      .orderBy(
        sql`NULLIF(REGEXP_REPLACE(${projects.contractNumber}, '\\D', '', 'g'), '')::numeric NULLS LAST`,
        projects.contractNumber
      );
  }

  async getProject(id: number): Promise<Project | undefined> {
    const [project] = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.companyId, cid())));
    return project;
  }

  // Creates the project with its collection address and links every supplier as a
  // preferred supplier, all or nothing.
  async createProject(project: InsertProject): Promise<Project> {
    return inTransaction(async () => {
      const [newProject] = await db.insert(projects).values({ ...withoutCompany(project), companyId: cid() }).returning();
      await this.createProjectDeliveryAddress({
        projectId: newProject.id,
        name: 'Collection',
        description: 'Collect from supplier depot',
        isCollection: true,
        isDefault: false,
        sortOrder: 0,
      });
      await this.syncProjectPreferredSuppliers(newProject.id);
      return newProject;
    });
  }

  async updateProject(id: number, project: Partial<InsertProject>): Promise<Project | undefined> {
    // Clean the data to avoid timestamp issues
    const cleanedData = withoutCompany({ ...project });
    delete (cleanedData as any).createdAt;
    delete (cleanedData as any).updatedAt;
    
    const [updatedProject] = await db
      .update(projects)
      .set({ ...cleanedData, updatedAt: new Date() })
      .where(and(eq(projects.id, id), eq(projects.companyId, cid())))
      .returning();
    return updatedProject;
  }

  async deleteProject(id: number): Promise<boolean> {
    const [inUse] = await db.select({ id: requisitions.id }).from(requisitions).where(eq(requisitions.projectId, id)).limit(1);
    const [epoInUse] = await db.select({ id: emergencyPos.id }).from(emergencyPos).where(eq(emergencyPos.projectId, id)).limit(1);
    if (inUse || epoInUse) throw new InUseError('This project has requisitions or emergency POs, so it can\'t be deleted. Mark it completed instead.');
    return inTransaction(async () => {
      if (!(await this.getProject(id))) return false;
      await db.delete(projectPreferredSuppliers).where(eq(projectPreferredSuppliers.projectId, id));
      await db.delete(projectDeliveryAddresses).where(eq(projectDeliveryAddresses.projectId, id));
      const result = await db.delete(projects).where(and(eq(projects.id, id), eq(projects.companyId, cid())));
      return (result.rowCount ?? 0) > 0;
    });
  }

  // Project Delivery Address operations
  async getProjectDeliveryAddresses(projectId: number): Promise<ProjectDeliveryAddress[]> {
    return db.select().from(projectDeliveryAddresses)
      .where(and(eq(projectDeliveryAddresses.projectId, projectId), inArray(projectDeliveryAddresses.projectId, companyProjectIds())))
      .orderBy(desc(projectDeliveryAddresses.isDefault), projectDeliveryAddresses.sortOrder, projectDeliveryAddresses.id);
  }

  async getProjectDeliveryAddress(id: number): Promise<ProjectDeliveryAddress | undefined> {
    const [address] = await db.select().from(projectDeliveryAddresses)
      .where(and(eq(projectDeliveryAddresses.id, id), inArray(projectDeliveryAddresses.projectId, companyProjectIds())));
    return address;
  }

  async createProjectDeliveryAddress(address: InsertProjectDeliveryAddress): Promise<ProjectDeliveryAddress> {
    if (!(await this.getProject(address.projectId))) throw new NotInCompanyError('Project', address.projectId);
    return inTransaction(async () => {
      // Only one default and one collection address per project.
      await advisoryLock(`project-addresses:${address.projectId}`);

      // If this is a collection address, ensure only one collection per project
      if (address.isCollection) {
        await db.update(projectDeliveryAddresses)
          .set({ isCollection: false })
          .where(and(
            eq(projectDeliveryAddresses.projectId, address.projectId),
            eq(projectDeliveryAddresses.isCollection, true)
          ));
      }

      // If this is set as default, remove default from other addresses
      if (address.isDefault) {
        await db.update(projectDeliveryAddresses)
          .set({ isDefault: false })
          .where(and(
            eq(projectDeliveryAddresses.projectId, address.projectId),
            eq(projectDeliveryAddresses.isDefault, true)
          ));
      }

      const [newAddress] = await db.insert(projectDeliveryAddresses).values(address).returning();
      return newAddress;
    });
  }

  async updateProjectDeliveryAddress(id: number, address: Partial<InsertProjectDeliveryAddress>): Promise<ProjectDeliveryAddress | undefined> {
    const existing = await this.getProjectDeliveryAddress(id);
    if (!existing) return undefined;
    // An address can't be moved to another project.
    delete (address as any).projectId;
    return inTransaction(async () => {
      await advisoryLock(`project-addresses:${existing.projectId}`);

      // If setting as collection, remove collection from other addresses
      if (address.isCollection) {
        await db.update(projectDeliveryAddresses)
          .set({ isCollection: false })
          .where(and(
            eq(projectDeliveryAddresses.projectId, existing.projectId),
            eq(projectDeliveryAddresses.isCollection, true)
          ));
      }

      // If setting as default, remove default from other addresses
      if (address.isDefault) {
        await db.update(projectDeliveryAddresses)
          .set({ isDefault: false })
          .where(and(
            eq(projectDeliveryAddresses.projectId, existing.projectId),
            eq(projectDeliveryAddresses.isDefault, true)
          ));
      }

      const cleanedData = { ...address };
      delete (cleanedData as any).createdAt;
      delete (cleanedData as any).updatedAt;
    
      const [updatedAddress] = await db
        .update(projectDeliveryAddresses)
        .set({ ...cleanedData, updatedAt: new Date() })
        .where(eq(projectDeliveryAddresses.id, id))
        .returning();
      return updatedAddress;
    });
  }

  async deleteProjectDeliveryAddress(id: number): Promise<boolean> {
    const result = await db.delete(projectDeliveryAddresses).where(and(eq(projectDeliveryAddresses.id, id), inArray(projectDeliveryAddresses.projectId, companyProjectIds())));
    return (result.rowCount ?? 0) > 0;
  }

  async addProjectPreferredSupplier(data: InsertProjectPreferredSuppliers): Promise<ProjectPreferredSuppliers> {
    if (!(await this.getProject(data.projectId))) throw new NotInCompanyError('Project', data.projectId);
    if (!(await this.getSupplier(data.supplierId))) throw new NotInCompanyError('Supplier', data.supplierId);
    const [result] = await db.insert(projectPreferredSuppliers).values(data).returning();
    return result;
  }

  async updateProjectPreferredSupplier(id: number, data: Partial<InsertProjectPreferredSuppliers>): Promise<ProjectPreferredSuppliers | undefined> {
    const [result] = await db
      .update(projectPreferredSuppliers)
      .set({ isEnabled: data.isEnabled, updatedAt: new Date() })
      .where(and(eq(projectPreferredSuppliers.id, id), inArray(projectPreferredSuppliers.projectId, companyProjectIds())))
      .returning();
    return result;
  }

  // Every supplier is linked to every project and switched on/off per project, so
  // "removing" one disables it; deleting the row would just get it re-added.
  async removeProjectPreferredSupplier(id: number): Promise<boolean> {
    const updated = await this.updateProjectPreferredSupplier(id, { isEnabled: false });
    return !!updated;
  }

  // Links any of the company's suppliers not yet on the project (enabled), in one statement.
  async syncProjectPreferredSuppliers(projectId: number): Promise<void> {
    await inTransaction(async () => {
      await advisoryLock(`project-preferred:${projectId}`);
      await db.execute(sql`
        INSERT INTO ${projectPreferredSuppliers} (project_id, supplier_id, is_enabled)
        SELECT ${projectId}, s.id, true FROM ${suppliers} s
        WHERE s.company_id = ${cid()}
          AND EXISTS (SELECT 1 FROM ${projects} p WHERE p.id = ${projectId} AND p.company_id = ${cid()})
          AND NOT EXISTS (SELECT 1 FROM ${projectPreferredSuppliers} pps WHERE pps.project_id = ${projectId} AND pps.supplier_id = s.id)
      `);
    });
  }

  async getProjectPreferredSuppliersWithDetails(projectId: number): Promise<(ProjectPreferredSuppliers & { supplier: Supplier })[]> {
    return await db.select({
      id: projectPreferredSuppliers.id,
      projectId: projectPreferredSuppliers.projectId,
      supplierId: projectPreferredSuppliers.supplierId,
      isEnabled: projectPreferredSuppliers.isEnabled,
      createdAt: projectPreferredSuppliers.createdAt,
      updatedAt: projectPreferredSuppliers.updatedAt,
      supplier: suppliers
    })
    .from(projectPreferredSuppliers)
    .innerJoin(suppliers, eq(suppliers.id, projectPreferredSuppliers.supplierId))
    .where(and(eq(projectPreferredSuppliers.projectId, projectId), eq(suppliers.companyId, cid())))
    .orderBy(desc(projectPreferredSuppliers.createdAt));
  }
}
