// Purchase orders and their audit trail.
import { users, projects, suppliers, supplierDepots, requisitions, purchaseOrders, purchaseOrderAuditTrail, emergencyPos, subcontractors } from "@shared/schema";
import { qbAttention } from "@shared/quickbooksFlag";
import { isQuickBooksConnected } from "./quickbooksSync";
import type { Requisition, PurchaseOrder, PurchaseOrderAuditTrail, InsertPurchaseOrder, InsertPurchaseOrderAuditTrail } from "@shared/schema";
import { txDb as db, inTransaction, advisoryLock } from "../dbTransaction";
import { eq, and, desc, sql, inArray, ne } from "drizzle-orm";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { getCompany } from "../companies";
import { NotInCompanyError, numberPrefix } from "./common";
import { RequisitionStorage } from "./requisitions";

export class PurchaseOrderStorage extends RequisitionStorage {
  async getPurchaseOrdersEnriched(): Promise<any[]> {
    const results = await db
      .select({
        po: purchaseOrders,
        requisitionId_r: requisitions.id,
        requisitionNumber: requisitions.requisitionNumber,
        requestedById: requisitions.requestedById,
        supplierDepotId: requisitions.supplierDepotId,
        worksType: requisitions.worksType,
        requisitionCreatedAt: requisitions.createdAt,
        deliveryDate: requisitions.deliveryDate,
        projectId: projects.id,
        projectName: projects.name,
        projectContractNumber: projects.contractNumber,
        supplierId: suppliers.id,
        supplierName: suppliers.name,
        subcontractorName: subcontractors.name,
        depotId: supplierDepots.id,
        depotName: supplierDepots.name,
        depotEmail: supplierDepots.email,
      })
      .from(purchaseOrders)
      .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
      .innerJoin(projects, eq(requisitions.projectId, projects.id))
      // Left joins: subcontractor POs have no supplier and must still be listed.
      .leftJoin(suppliers, eq(requisitions.supplierId, suppliers.id))
      .leftJoin(subcontractors, eq(requisitions.subcontractorId, subcontractors.id))
      .leftJoin(supplierDepots, eq(requisitions.supplierDepotId, supplierDepots.id))
      .where(eq(purchaseOrders.companyId, cid()))
      .orderBy(desc(purchaseOrders.createdAt));

    const approverIds = Array.from(new Set(results.map(r => r.po.approvedById).filter(Boolean)));
    let approverMap = new Map<string, string>();
    if (approverIds.length > 0) {
      const approverUsers = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email }).from(users).where(inArray(users.id, approverIds as string[]));
      approverMap = new Map(approverUsers.map(u => [
        u.id,
        u.firstName && u.lastName ? `${u.firstName} ${u.lastName}`.trim() : u.email
      ]));
    }

    const qbConnected = await isQuickBooksConnected();

    return results.map(row => ({
      ...row.po,
      qbAttention: qbAttention(row.po, qbConnected),
      depot: row.depotId ? { id: row.depotId, name: row.depotName, email: row.depotEmail } : null,
      supplier: { id: row.supplierId, name: row.supplierName ?? row.subcontractorName },
      project: { id: row.projectId, name: row.projectName, contractNumber: row.projectContractNumber },
      requisition: { id: row.requisitionId_r, requisitionNumber: row.requisitionNumber, requestedById: row.requestedById, supplierDepotId: row.supplierDepotId, worksType: row.worksType, createdAt: row.requisitionCreatedAt, deliveryDate: row.deliveryDate },
      approvedByName: row.po.approvedById ? approverMap.get(row.po.approvedById) || null : null,
    }));
  }

  async getPurchaseOrder(id: number): Promise<PurchaseOrder | undefined> {
    const [purchaseOrder] = await db.select().from(purchaseOrders).where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.companyId, cid())));
    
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
        console.error(`Error fetching depot for purchase order ${id}:`, error);
      }
    }
    
    return purchaseOrder;
  }

  // PO numbers are unique across all companies, so collision checks look everywhere.
  protected async poNumberTaken(poNumber: string): Promise<boolean> {
    const [row] = await db.select({ id: purchaseOrders.id }).from(purchaseOrders).where(eq(purchaseOrders.poNumber, poNumber)).limit(1);
    return !!row;
  }

  // The current company's latest PO numbers, newest first.
  async getRecentPoNumbers(limit: number): Promise<string[]> {
    const rows = await db
      .select({ poNumber: purchaseOrders.poNumber })
      .from(purchaseOrders)
      .where(eq(purchaseOrders.companyId, cid()))
      .orderBy(desc(purchaseOrders.createdAt))
      .limit(limit);
    return rows.map((r) => r.poNumber);
  }

  async createPurchaseOrder(purchaseOrderData: InsertPurchaseOrder): Promise<PurchaseOrder> {
    let poNumber = purchaseOrderData.poNumber;

    // If no PO number provided, generate one automatically with retry for race conditions
    // The linked requisition must belong to the active company.
    if (!(await this.getRequisition(purchaseOrderData.requisitionId))) {
      throw new NotInCompanyError('Requisition', purchaseOrderData.requisitionId);
    }

    return inTransaction(async () => {
      if (!poNumber) {
        // PO numbers are unique across all companies, so the sequence is read across
        // every company sharing this prefix, under a lock.
        const year = new Date().getFullYear();
        const numberPattern = `${await numberPrefix()}PO-${year}-%`;
        await advisoryLock(`po-number:${numberPattern}`);
        const [{ max }] = await db.select({
          max: sql<string>`MAX(SUBSTRING(${purchaseOrders.poNumber} FROM '[0-9]+$')::integer)`
        }).from(purchaseOrders).where(sql`${purchaseOrders.poNumber} LIKE ${numberPattern}`);
        const sequence = max ? parseInt(max) + 1 : 1;
        poNumber = numberPattern.replace('%', sequence.toString().padStart(5, '0'));
      } else if (await this.poNumberTaken(poNumber)) {
        throw new Error(`Purchase Order number ${poNumber} already exists. Please use a different PO number.`);
      }

      // One live PO per requisition.
      await advisoryLock(`requisition:${purchaseOrderData.requisitionId}`);
      const [existing] = await db.select({ id: purchaseOrders.id }).from(purchaseOrders).where(and(
        eq(purchaseOrders.requisitionId, purchaseOrderData.requisitionId),
        ne(purchaseOrders.status, 'cancelled'),
      ));
      if (existing) {
        throw new Error('This requisition already has a purchase order');
      }

      const [newPurchaseOrder] = await db
        .insert(purchaseOrders)
        .values({
          ...withoutCompany(purchaseOrderData),
          companyId: cid(),
          poNumber: poNumber!,
        })
        .returning();
      return newPurchaseOrder;
    });
  }

  async updatePurchaseOrder(id: number, purchaseOrderData: Partial<InsertPurchaseOrder>): Promise<PurchaseOrder | undefined> {
    const [updatedPurchaseOrder] = await db
      .update(purchaseOrders)
      .set({
        ...withoutCompany(purchaseOrderData),
        updatedAt: new Date()
      })
      .where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.companyId, cid())))
      .returning();
    return updatedPurchaseOrder;
  }

  // Moves a PO to a new status only if it is still in the expected one.
  async transitionPurchaseOrderStatus(id: number, expectedStatus: string, data: Partial<InsertPurchaseOrder>): Promise<PurchaseOrder | undefined> {
    const [updated] = await db
      .update(purchaseOrders)
      .set({ ...withoutCompany(data), updatedAt: new Date() })
      .where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.companyId, cid()), eq(purchaseOrders.status, expectedStatus)))
      .returning();
    return updated;
  }

  async deletePurchaseOrder(id: number, deletionReason?: string, userInfo?: { userId: string, userName: string, ipAddress?: string, userAgent?: string }): Promise<boolean> {
    return inTransaction(async () => {
      // First get the purchase order with full details for audit trail
      const purchaseOrder = await this.getPurchaseOrder(id);
      if (!purchaseOrder) {
        return false;
      }

      // Get related data for audit trail
      const requisition = await this.getRequisition(purchaseOrder.requisitionId);
      const project = requisition ? await this.getProject(requisition.projectId) : null;
      const supplier = requisition?.supplierId ? await this.getSupplier(requisition.supplierId) : null;

      // Create audit trail entry BEFORE deletion
      if (userInfo) {
        await this.createPurchaseOrderAuditTrail({
          purchaseOrderId: purchaseOrder.id,
          poNumber: purchaseOrder.poNumber,
          requisitionId: purchaseOrder.requisitionId,
          action: 'deleted',
          actionDetails: {
            reason: deletionReason || 'No reason provided',
            totalAmount: purchaseOrder.totalAmount,
            status: purchaseOrder.status,
            issueDate: purchaseOrder.issueDate,
            deletedOrderDetails: {
              poNumber: purchaseOrder.poNumber,
              requisitionId: purchaseOrder.requisitionId,
              totalAmount: purchaseOrder.totalAmount,
              status: purchaseOrder.status,
              issueDate: purchaseOrder.issueDate
            }
          },
          performedBy: userInfo.userId,
          performedByName: userInfo.userName,
          ipAddress: userInfo.ipAddress,
          userAgent: userInfo.userAgent,
          metadata: {
            project: project ? { id: project.id, name: project.name, contractNumber: project.contractNumber } : null,
            supplier: supplier ? { id: supplier.id, name: supplier.name } : null,
            requisition: requisition ? { id: requisition.id, requisitionNumber: requisition.requisitionNumber } : null
          }
        });
      }

      const result = await db
        .delete(purchaseOrders)
        .where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.companyId, cid())))
        .returning();

      // The requisition goes back to the start of the approval chain, with the old
      // approvals cleared so they can't be mistaken for fresh ones.
      if (result.length > 0 && requisition) {
        await db
          .update(requisitions)
          .set({
            status: 'pending',
            contractsApprovedById: null,
            contractsApprovedByName: null,
            contractsApprovedAt: null,
            financialControllerApprovedById: null,
            financialControllerApprovedByName: null,
            financialControllerApprovedAt: null,
            financialControllerNote: null,
            updatedAt: new Date()
          })
          .where(and(eq(requisitions.id, purchaseOrder.requisitionId), eq(requisitions.companyId, cid())));
      }

      return result.length > 0;
    });
  }

  // Purchase Order Audit Trail operations
  async createPurchaseOrderAuditTrail(auditTrail: InsertPurchaseOrderAuditTrail): Promise<PurchaseOrderAuditTrail> {
    const [newAuditTrail] = await db
      .insert(purchaseOrderAuditTrail)
      .values({ ...withoutCompany(auditTrail), companyId: cid() })
      .returning();
    return newAuditTrail;
  }

  async getPurchaseOrderAuditTrail(poNumber?: string): Promise<PurchaseOrderAuditTrail[]> {
    const inCompany = eq(purchaseOrderAuditTrail.companyId, cid());
    const query = db
      .select()
      .from(purchaseOrderAuditTrail)
      .where(poNumber ? and(inCompany, eq(purchaseOrderAuditTrail.poNumber, poNumber)) : inCompany)
      .orderBy(desc(purchaseOrderAuditTrail.timestamp));
    
    if (poNumber) {
      return query;
    }
    
    return query.limit(100); // Return last 100 entries if no specific PO number
  }

  // Format: <COMPANY CODE>-EPO-DDMMYY-XXX (e.g. CCE-EPO-281026-001), dated in UK time.
  // Call inside a transaction so the lock holds until the new row is inserted.
  async generateEmergencyPoNumber(): Promise<string> {
    const [day, month, year] = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London', day: '2-digit', month: '2-digit', year: '2-digit',
    }).format(new Date()).split('/');
    const company = await getCompany(cid());
    const prefix = `${company?.code ?? 'CCE'}-EPO-${day}${month}${year}`;
    await advisoryLock(`epo-number:${prefix}`);
    const [{ max }] = await db.select({
      max: sql<string>`MAX(SUBSTRING(${emergencyPos.epoNumber} FROM '[0-9]+$')::integer)`
    }).from(emergencyPos).where(sql`${emergencyPos.epoNumber} LIKE ${prefix + '-%'}`);
    const nextSequence = max ? parseInt(max) + 1 : 1;
    return `${prefix}-${String(nextSequence).padStart(3, '0')}`;
  }
}
