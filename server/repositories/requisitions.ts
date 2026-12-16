// Requisitions and their items.
import { projects, suppliers, requisitions, requisitionItems, purchaseOrders, subcontractors } from "@shared/schema";
import type { User, Project, Supplier, Requisition, RequisitionItem, PurchaseOrder, Subcontractor, InsertRequisition, InsertRequisitionItem } from "@shared/schema";
import { txDb as db, inTransaction, advisoryLock } from "../dbTransaction";
import { eq, and, or, desc, sql, inArray } from "drizzle-orm";
import ErrorLogger from "../errorLogger";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { companyRequisitionIds, NotInCompanyError, likePattern, numberPrefix } from "./common";
import { ProjectStorage } from "./projects";
import { codingForReplacement } from "../quickbooksCoding";
import { itemsFingerprint } from "@shared/requisitionFingerprint";

export class RequisitionStorage extends ProjectStorage {
  async getRequisitionsPaginated(options: {
    page?: number;
    pageSize?: number;
    status?: string;
    projectId?: number;
    search?: string;
    userId?: string;
    worksType?: string;
  }): Promise<{
    requisitions: Requisition[];
    totalCount: number;
    statusCounts: {
      pending: number;
      contracts_approved: number;
      financial_controller_approved: number;
      approved: number;
      processed: number;
      rejected: number;
      cancelled: number;
      all: number;
    };
  }> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const pageSize = Math.min(200, Math.max(1, Math.floor(options.pageSize || 50)));
    const { status, projectId, search, userId, worksType } = options;
    const offset = (page - 1) * pageSize;

    // Filters shared by the list and the per-status tab counts.
    const sharedConditions = [eq(requisitions.companyId, cid())];
    if (userId) {
      sharedConditions.push(eq(requisitions.requestedById, userId));
    }
    if (projectId) {
      sharedConditions.push(eq(requisitions.projectId, projectId));
    }
    if (worksType === 'untagged') {
      sharedConditions.push(sql`${requisitions.worksType} IS NULL`);
    } else if (worksType) {
      sharedConditions.push(eq(requisitions.worksType, worksType));
    }
    if (search?.trim()) {
      const pattern = likePattern(search.trim());
      sharedConditions.push(or(
        sql`${requisitions.requisitionNumber} ILIKE ${pattern} ESCAPE '\\'`,
        sql`EXISTS (SELECT 1 FROM ${projects} WHERE ${projects.id} = ${requisitions.projectId} AND (${projects.name} ILIKE ${pattern} ESCAPE '\\' OR ${projects.contractNumber} ILIKE ${pattern} ESCAPE '\\'))`,
        sql`EXISTS (SELECT 1 FROM ${suppliers} WHERE ${suppliers.id} = ${requisitions.supplierId} AND ${suppliers.name} ILIKE ${pattern} ESCAPE '\\')`,
        sql`EXISTS (SELECT 1 FROM ${subcontractors} WHERE ${subcontractors.id} = ${requisitions.subcontractorId} AND ${subcontractors.name} ILIKE ${pattern} ESCAPE '\\')`,
        sql`${requisitions.requestedByName} ILIKE ${pattern} ESCAPE '\\'`,
      )!);
    }

    const listConditions = [...sharedConditions];
    if (status) {
      listConditions.push(sql`LOWER(${requisitions.status}) = ${status.toLowerCase()}`);
    }

    const paginatedRequisitions = await db.select().from(requisitions)
      .where(and(...listConditions))
      .orderBy(desc(requisitions.createdAt), desc(requisitions.id))
      .limit(pageSize)
      .offset(offset);

    const [{ count: totalCount }] = await db.select({ count: sql<number>`COUNT(*)::int` })
      .from(requisitions)
      .where(and(...listConditions));

    const statusResults = await db
      .select({ status: sql<string>`LOWER(${requisitions.status})`, count: sql<number>`COUNT(*)::int` })
      .from(requisitions)
      .where(and(...sharedConditions))
      .groupBy(sql`LOWER(${requisitions.status})`);

    const statusCounts = {
      pending: 0,
      contracts_approved: 0,
      financial_controller_approved: 0,
      approved: 0,
      processed: 0,
      rejected: 0,
      cancelled: 0,
      all: 0,
    };
    for (const result of statusResults) {
      const count = Number(result.count) || 0;
      statusCounts.all += count;
      const key = result.status === 'denied' ? 'rejected' : result.status;
      if (key in statusCounts && key !== 'all') {
        statusCounts[key as keyof typeof statusCounts] += count;
      }
    }

    return {
      requisitions: paginatedRequisitions,
      totalCount: Number(totalCount) || 0,
      statusCounts,
    };
  }


  async getRequisition(id: number): Promise<Requisition | undefined> {
    const [requisition] = await db.select().from(requisitions).where(and(eq(requisitions.id, id), eq(requisitions.companyId, cid())));
    
    // If requisition has a depot, fetch it and add it to the response
    if (requisition && requisition.supplierDepotId) {
      try {
        const depot = await this.getSupplierDepot(requisition.supplierDepotId);
        // Add depot to requisition object
        (requisition as any).depot = depot;
      } catch (error) {
        console.error(`Error fetching depot ${requisition.supplierDepotId}:`, error);
      }
    }
    
    return requisition;
  }

  // Every record a requisition points at must belong to the active company, and the
  // depot / delivery address must belong to the chosen supplier / project.
  protected async assertRequisitionReferences(data: Partial<InsertRequisition>, current?: Requisition): Promise<void> {
    const projectId = data.projectId ?? current?.projectId;
    const supplierId = data.supplierId !== undefined ? data.supplierId : current?.supplierId;

    if (data.projectId !== undefined && !(await this.getProject(data.projectId))) {
      throw new NotInCompanyError('Project', data.projectId);
    }
    if (data.supplierId && !(await this.getSupplier(data.supplierId))) {
      throw new NotInCompanyError('Supplier', data.supplierId);
    }
    if (data.subcontractorId && !(await this.getSubcontractor(data.subcontractorId))) {
      throw new NotInCompanyError('Subcontractor', data.subcontractorId);
    }
    if (data.supplierDepotId === -1) data.supplierDepotId = null;
    if (data.supplierDepotId) {
      const depot = await this.getSupplierDepot(data.supplierDepotId);
      if (!depot || depot.supplierId !== supplierId) {
        throw new NotInCompanyError('Supplier depot', data.supplierDepotId);
      }
    }
    if (data.projectDeliveryAddressId === -1) data.projectDeliveryAddressId = null;
    if (data.projectDeliveryAddressId) {
      const address = await this.getProjectDeliveryAddress(data.projectDeliveryAddressId);
      if (!address || address.projectId !== projectId) {
        throw new NotInCompanyError('Project delivery address', data.projectDeliveryAddressId);
      }
    }
  }

  // An identical requisition from the same person in the last 2 minutes is an accidental
  // double submit (double-click, retry, second tab). Called under a per-user lock.
  private async findRecentDuplicateRequisition(data: InsertRequisition, items: InsertRequisitionItem[]): Promise<Requisition | undefined> {
    if (!data.requestedById) return undefined;
    const since = new Date(Date.now() - 2 * 60 * 1000);
    const candidates = await db.select().from(requisitions).where(and(
      eq(requisitions.companyId, cid()),
      eq(requisitions.requestedById, data.requestedById),
      eq(requisitions.projectId, data.projectId),
      data.supplierId ? eq(requisitions.supplierId, data.supplierId) : sql`${requisitions.supplierId} IS NULL`,
      data.subcontractorId ? eq(requisitions.subcontractorId, data.subcontractorId) : sql`${requisitions.subcontractorId} IS NULL`,
      eq(requisitions.totalAmount, String(data.totalAmount)),
      sql`${requisitions.status} NOT IN ('cancelled', 'rejected')`,
      sql`${requisitions.createdAt} > ${since}`,
    ));
    const wanted = itemsFingerprint(items);
    for (const candidate of candidates) {
      const existing = await db.select().from(requisitionItems).where(eq(requisitionItems.requisitionId, candidate.id));
      if (itemsFingerprint(existing) === wanted) return candidate;
    }
    return undefined;
  }

  async createRequisition(requisitionData: InsertRequisition, items: InsertRequisitionItem[], options: { skipContractsApproval?: boolean } = {}): Promise<Requisition & { duplicate?: boolean }> {
    try {
      await this.assertRequisitionReferences(requisitionData);

      // Store the requester's name for historical purposes (in case the user is deleted later)
      if (requisitionData.requestedById) {
        const user = await this.getUser(requisitionData.requestedById);
        if (!user) {
          throw new Error(`User with ID ${requisitionData.requestedById} does not exist`);
        }
        requisitionData.requestedByName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
      }

      const year = new Date().getFullYear();
      const prefix = await numberPrefix();
      const numberPattern = `${prefix}REQ-${year}-%`;

      return await inTransaction(async () => {
        if (requisitionData.requestedById) {
          await advisoryLock(`requisition-submit:${requisitionData.requestedById}`);
          const duplicate = await this.findRecentDuplicateRequisition(requisitionData, items);
          if (duplicate) return { ...duplicate, duplicate: true };
        }

        // Requisition numbers are unique across all companies, so the sequence is
        // read across all companies sharing this prefix, under a lock.
        await advisoryLock(`requisition-number:${numberPattern}`);
        const [{ max }] = await db.select({
          max: sql<string>`MAX(SUBSTRING(${requisitions.requisitionNumber} FROM '[0-9]+$')::integer)`
        }).from(requisitions).where(sql`${requisitions.requisitionNumber} LIKE ${numberPattern}`);

        const sequence = max ? parseInt(max) + 1 : 1;
        const requisitionNumber = `${prefix}REQ-${year}-${sequence.toString().padStart(4, '0')}`;

        const [newRequisition] = await db
          .insert(requisitions)
          .values({
            ...withoutCompany(requisitionData),
            companyId: cid(),
            requisitionNumber,
            // The requester stands in for the Contracts Manager. now() is the same instant as
            // created_at, which is how a skipped step is told apart from a real approval.
            ...(options.skipContractsApproval && {
              status: 'contracts_approved',
              contractsApprovedById: requisitionData.requestedById,
              contractsApprovedByName: requisitionData.requestedByName,
              contractsApprovedAt: sql`now()`,
            }),
          })
          .returning();

        if (items.length > 0) {
          await db
            .insert(requisitionItems)
            .values(
              items.map(item => ({
                ...item,
                requisitionId: newRequisition.id,
                quantity: String(item.quantity),
                unitPrice: String(item.unitPrice),
                totalPrice: String(item.totalPrice || "0")
              }))
            );
        }

        return newRequisition;
      });
    } catch (error) {
      console.error("Database error creating requisition:", error instanceof Error ? error.message : error);
      await ErrorLogger.logDatabaseError('createRequisition', error instanceof Error ? error : new Error(String(error)), requisitionData.requestedById ?? undefined, undefined, {
        projectId: requisitionData.projectId,
        supplierId: requisitionData.supplierId,
        subcontractorId: requisitionData.subcontractorId,
        itemCount: items.length,
      });
      throw error;
    }
  }

  async updateRequisition(id: number, requisitionData: Partial<InsertRequisition>): Promise<Requisition | undefined> {
    const current = await this.getRequisition(id);
    if (!current) return undefined;
    await this.assertRequisitionReferences(requisitionData, current);
    const [updatedRequisition] = await db
      .update(requisitions)
      .set({
        ...withoutCompany(requisitionData),
        // A one-off QuickBooks vendor was chosen for the old supplier.
        ...(requisitionData.supplierId !== undefined && requisitionData.supplierId !== current.supplierId && { qbVendorId: null }),
        updatedAt: new Date(),
      })
      .where(and(eq(requisitions.id, id), eq(requisitions.companyId, cid())))
      .returning();
    return updatedRequisition;
  }

  // Moves a requisition to a new status only if it is still in the expected one.
  // Returns undefined when another request changed it first.
  async transitionRequisitionStatus(id: number, expectedStatuses: string[], data: Partial<InsertRequisition>): Promise<Requisition | undefined> {
    const [updated] = await db
      .update(requisitions)
      .set({ ...withoutCompany(data), updatedAt: new Date() })
      .where(and(
        eq(requisitions.id, id),
        eq(requisitions.companyId, cid()),
        inArray(sql`lower(${requisitions.status})`, expectedStatuses),
      ))
      .returning();
    return updated;
  }

  // Replaces a requisition's items and recomputes its total, atomically.
  async replaceRequisitionItems(requisitionId: number, items: InsertRequisitionItem[]): Promise<void> {
    await inTransaction(async () => {
      // Items are deleted and re-inserted (new ids), so the Financial Controller's QuickBooks
      // coding is carried over to the matching new lines.
      const carried = codingForReplacement(await this.getRequisitionItems(requisitionId), items);

      await this.deleteRequisitionItems(requisitionId);
      if (carried.length > 0) await this.createRequisitionItems(requisitionId, carried);
    });
  }

  async getRequisitionItems(requisitionId: number): Promise<RequisitionItem[]> {
    return db
      .select()
      .from(requisitionItems)
      .where(and(eq(requisitionItems.requisitionId, requisitionId), inArray(requisitionItems.requisitionId, companyRequisitionIds())))
      .orderBy(requisitionItems.id);
  }

  async createRequisitionItems(requisitionId: number, items: InsertRequisitionItem[]): Promise<void> {
    if (items.length > 0) {
      if (!(await this.getRequisition(requisitionId))) throw new NotInCompanyError('Requisition', requisitionId);
      await db
        .insert(requisitionItems)
        .values(
          items.map(item => ({
            ...item,
            requisitionId,
            quantity: String(item.quantity),
            unitPrice: String(item.unitPrice),
            totalPrice: String(item.totalPrice || "0")
          }))
        );
    }
  }

  async deleteRequisitionItems(requisitionId: number): Promise<void> {
    await db
      .delete(requisitionItems)
      .where(and(eq(requisitionItems.requisitionId, requisitionId), inArray(requisitionItems.requisitionId, companyRequisitionIds())));
  }

  async getPurchaseOrderByRequisition(requisitionId: number): Promise<PurchaseOrder | undefined> {
    const [purchaseOrder] = await db
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.requisitionId, requisitionId), eq(purchaseOrders.companyId, cid())))
      // A requisition may have cancelled POs from earlier attempts; the live one wins.
      .orderBy(sql`${purchaseOrders.status} = 'cancelled'`, desc(purchaseOrders.id))
      .limit(1);
    
    // If purchase order exists, get the related requisition and depot information
    if (purchaseOrder) {
      try {
        const requisition = await this.getRequisition(purchaseOrder.requisitionId);
        if (requisition && requisition.supplierDepotId) {
          const depot = await this.getSupplierDepot(requisition.supplierDepotId);
          // Add depot to purchase order object
          (purchaseOrder as any).depot = depot;
        }
      } catch (error) {
        console.error(`Error fetching depot for purchase order by requisition ${requisitionId}:`, error);
      }
    }
    
    return purchaseOrder;
  }

  async getRequisitionsByStatus(): Promise<{ status: string, count: number }[]> {
    return db.select({
      status: requisitions.status,
      count: sql<number>`COUNT(*)`
    })
    .from(requisitions)
    .where(eq(requisitions.companyId, cid()))
    .groupBy(requisitions.status);
  }
}
