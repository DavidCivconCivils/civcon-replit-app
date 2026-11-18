// Suppliers, depots, catalogue items, merge and audit trail.
import { users, projects, suppliers, supplierDepots, requisitions, purchaseOrders, supplierItems, projectPreferredSuppliers, supplierAuditTrail, emergencyPos } from "@shared/schema";
import type { Supplier, SupplierDepot, SupplierItem, SupplierAuditTrail, InsertSupplier, InsertSupplierDepot, InsertSupplierItem, InsertSupplierAuditTrail } from "@shared/schema";
import { txDb as db, inTransaction } from "../dbTransaction";
import { eq, and, or, desc, sql, count, inArray, ilike, ne } from "drizzle-orm";
import { currentCompanyId as cid, withoutCompany } from "../companyContext";
import { companySupplierIds, NotInCompanyError, issuedPo, InUseError, likePattern } from "./common";
import { SubcontractorStorage } from "./subcontractors";

export class SupplierStorage extends SubcontractorStorage {
  // Supplier operations
  async getSuppliers(): Promise<Supplier[]> {
    const results = await db
      .select({
        supplier: suppliers,
        createdByUser: {
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        },
      })
      .from(suppliers)
      .leftJoin(users, eq(suppliers.createdBy, users.id))
      .where(eq(suppliers.companyId, cid()))
      .orderBy(desc(suppliers.createdAt));
      
    return results.map(r => ({
      ...r.supplier,
      createdBy: r.createdByUser ? {
        id: r.createdByUser.id,
        firstName: r.createdByUser.firstName || '',
        lastName: r.createdByUser.lastName || '',
        email: r.createdByUser.email || '',
      } : null,
    })) as any;
  }

  async searchSuppliers(searchTerm: string): Promise<Supplier[]> {
    // Search suppliers by name, email, or item names/descriptions
    const searchTerms = searchTerm.toLowerCase().split(' ').filter(k => k.length > 0);
    
    if (searchTerms.length === 0) {
      return this.getSuppliers(); // Return all suppliers if no search terms
    }
    
    // Use a subquery to find supplier IDs that have items matching the search
    const supplierIds = db
      .selectDistinct({ supplierId: supplierItems.supplierId })
      .from(supplierItems)
      .where(
        or(
          ...searchTerms.map(term =>
            or(
              sql`${supplierItems.itemName} ILIKE ${likePattern(term)} ESCAPE '\\'`,
              sql`${supplierItems.description} ILIKE ${likePattern(term)} ESCAPE '\\'`
            )
          )
        )
      );
      
    // Get the suppliers that match the search terms
    const results = await db
      .select({
        supplier: suppliers,
        createdByUser: {
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        },
      })
      .from(suppliers)
      .leftJoin(users, eq(suppliers.createdBy, users.id))
      .where(and(eq(suppliers.companyId, cid()),
        or(
          inArray(suppliers.id, supplierIds),
          // Also search supplier name and email directly
          ...searchTerms.map(term =>
            or(
              sql`${suppliers.name} ILIKE ${likePattern(term)} ESCAPE '\\'`,
              sql`${suppliers.email} ILIKE ${likePattern(term)} ESCAPE '\\'`
            )
          )
        )
      ))
      .orderBy(desc(suppliers.createdAt));
      // No limit: this powers supplier dropdowns, which must list every match.
      
    return results.map(r => ({
      ...r.supplier,
      createdBy: r.createdByUser ? {
        id: r.createdByUser.id,
        firstName: r.createdByUser.firstName || '',
        lastName: r.createdByUser.lastName || '',
        email: r.createdByUser.email || '',
      } : null,
    })) as any;
  }

  async getSupplier(id: number): Promise<Supplier | undefined> {
    const [supplier] = await db.select().from(suppliers).where(and(eq(suppliers.id, id), eq(suppliers.companyId, cid())));
    return supplier;
  }

  async createSupplier(supplier: InsertSupplier): Promise<Supplier> {
    const [newSupplier] = await db.insert(suppliers).values({ ...withoutCompany(supplier), companyId: cid() }).returning();
    return newSupplier;
  }

  async updateSupplier(id: number, supplier: Partial<InsertSupplier>, auditData?: { userId: string; ipAddress?: string; userAgent?: string; changeReason?: string }): Promise<Supplier | undefined> {
    // Get the original supplier for audit trail
    const originalSupplier = await this.getSupplier(id);
    if (!originalSupplier) return undefined;

    // Clean the data to avoid timestamp issues
    const cleanedData = withoutCompany({ ...supplier });
    delete (cleanedData as any).createdAt;
    delete (cleanedData as any).updatedAt;
    
    // The change and its audit rows are written together. The main depot is kept in
    // step with the supplier's contact details by the route.
    return inTransaction(async () => {
      const [updatedSupplier] = await db
        .update(suppliers)
        .set({ ...cleanedData, updatedAt: new Date() })
        .where(and(eq(suppliers.id, id), eq(suppliers.companyId, cid())))
        .returning();

      if (updatedSupplier && auditData) {
        for (const [field, newValue] of Object.entries(cleanedData)) {
          const oldValue = originalSupplier[field as keyof Supplier];
          if (JSON.stringify(oldValue ?? null) === JSON.stringify(newValue ?? null)) continue;
          await this.createSupplierAuditTrail({
            supplierId: id,
            userId: auditData.userId,
            action: 'updated',
            fieldChanged: field,
            oldValue: oldValue == null ? '' : String(oldValue),
            newValue: newValue == null ? '' : String(newValue),
            changeReason: auditData.changeReason,
            ipAddress: auditData.ipAddress,
            userAgent: auditData.userAgent,
          });
        }
      }
      return updatedSupplier;
    });
  }

  // Suppliers with order history are kept for the record (archive them instead);
  // others are removed together with their catalogue, depots and project links.
  async deleteSupplier(id: number, _confirmed: boolean = false): Promise<{success: boolean, requiresConfirmation?: boolean, message?: string}> {
    if (!(await this.getSupplier(id))) return { success: false };

    const [{ count: requisitionCount }] = await db.select({ count: sql<number>`count(*)::int` }).from(requisitions).where(eq(requisitions.supplierId, id));
    const [{ count: epoCount }] = await db.select({ count: sql<number>`count(*)::int` }).from(emergencyPos).where(eq(emergencyPos.supplierId, id));
    if (requisitionCount > 0 || epoCount > 0) {
      throw new InUseError(`This supplier has ${requisitionCount} requisition(s) and ${epoCount} emergency PO(s) on record, so it can't be deleted. Archive it instead, or merge it into another supplier.`);
    }

    return inTransaction(async () => {
      await db.delete(projectPreferredSuppliers).where(eq(projectPreferredSuppliers.supplierId, id));
      await db.delete(supplierItems).where(eq(supplierItems.supplierId, id));
      await db.delete(supplierDepots).where(eq(supplierDepots.supplierId, id));
      const result = await db.delete(suppliers).where(and(eq(suppliers.id, id), eq(suppliers.companyId, cid())));
      return { success: (result.rowCount ?? 0) > 0 };
    });
  }

  // Supplier merge operations
  async getMergePreview(supplierId: number): Promise<{
    requisitions: number;
    purchaseOrders: number;
    items: number;
    depots: number;
  }> {
    if (!(await this.getSupplier(supplierId))) throw new NotInCompanyError('Supplier', supplierId);
    const [reqCount] = await db.select({ count: sql<number>`count(*)` }).from(requisitions).where(eq(requisitions.supplierId, supplierId));
    const [poCount] = await db.select({ count: sql<number>`count(*)` }).from(purchaseOrders)
      .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
      .where(eq(requisitions.supplierId, supplierId));
    const [itemCount] = await db.select({ count: sql<number>`count(*)` }).from(supplierItems).where(eq(supplierItems.supplierId, supplierId));
    const [depotCount] = await db.select({ count: sql<number>`count(*)` }).from(supplierDepots).where(eq(supplierDepots.supplierId, supplierId));
    
    return {
      requisitions: reqCount.count,
      purchaseOrders: poCount.count,
      items: itemCount.count,
      depots: depotCount.count,
    };
  }

  // Moves everything that refers to the transferred supplier onto the kept one, then
  // removes it. Runs in one transaction so a failure leaves both suppliers intact.
  async mergeSuppliers(keepSupplierId: number, transferSupplierId: number): Promise<void> {
    if (keepSupplierId === transferSupplierId) {
      throw new Error("A supplier can't be merged into itself");
    }
    const transferredSupplier = await this.getSupplier(transferSupplierId);
    if (!transferredSupplier) {
      throw new NotInCompanyError('Supplier', transferSupplierId);
    }
    if (!(await this.getSupplier(keepSupplierId))) {
      throw new NotInCompanyError('Supplier', keepSupplierId);
    }

    await inTransaction(async () => {
      await db.update(requisitions)
        .set({ supplierId: keepSupplierId })
        .where(eq(requisitions.supplierId, transferSupplierId));
      await db.update(emergencyPos)
        .set({ supplierId: keepSupplierId })
        .where(eq(emergencyPos.supplierId, transferSupplierId));
      await db.update(supplierItems)
        .set({ supplierId: keepSupplierId })
        .where(eq(supplierItems.supplierId, transferSupplierId));
      await db.update(supplierAuditTrail)
        .set({ supplierId: keepSupplierId })
        .where(eq(supplierAuditTrail.supplierId, transferSupplierId));

      // The transferred supplier's main depot becomes a branch of the kept supplier,
      // keeping its id so requisitions that point at it stay valid.
      await db.update(supplierDepots)
        .set({ supplierId: keepSupplierId, isMain: false, name: sql`'Former HQ - ' || ${transferredSupplier.name}` })
        .where(and(eq(supplierDepots.supplierId, transferSupplierId), eq(supplierDepots.isMain, true)));
      await db.update(supplierDepots)
        .set({ supplierId: keepSupplierId, isMain: false })
        .where(eq(supplierDepots.supplierId, transferSupplierId));

      await db.delete(projectPreferredSuppliers).where(eq(projectPreferredSuppliers.supplierId, transferSupplierId));
      await db.delete(suppliers).where(and(eq(suppliers.id, transferSupplierId), eq(suppliers.companyId, cid())));
    });
  }

  // Supplier Depot operations
  async getSupplierDepots(supplierId: number): Promise<SupplierDepot[]> {
    return db.select().from(supplierDepots)
      .where(and(eq(supplierDepots.supplierId, supplierId), inArray(supplierDepots.supplierId, companySupplierIds())))
      .orderBy(supplierDepots.name);
  }

  async getSupplierDepot(id: number): Promise<SupplierDepot | undefined> {
    const [depot] = await db.select().from(supplierDepots).where(and(eq(supplierDepots.id, id), inArray(supplierDepots.supplierId, companySupplierIds())));
    return depot;
  }

  async createSupplierDepot(depot: InsertSupplierDepot): Promise<SupplierDepot> {
    if (!(await this.getSupplier(depot.supplierId))) throw new NotInCompanyError('Supplier', depot.supplierId);
    const [newDepot] = await db.insert(supplierDepots).values(depot).returning();
    return newDepot;
  }

  async updateSupplierDepot(id: number, depot: Partial<InsertSupplierDepot>): Promise<SupplierDepot | undefined> {
    // Clean the data to avoid timestamp issues
    const cleanedData = { ...depot };
    delete (cleanedData as any).createdAt;
    delete (cleanedData as any).updatedAt;
    if (cleanedData.supplierId !== undefined && !(await this.getSupplier(cleanedData.supplierId))) {
      throw new NotInCompanyError('Supplier', cleanedData.supplierId);
    }
    
    const [updatedDepot] = await db
      .update(supplierDepots)
      .set({ ...cleanedData, updatedAt: new Date() })
      .where(and(eq(supplierDepots.id, id), inArray(supplierDepots.supplierId, companySupplierIds())))
      .returning();
    return updatedDepot;
  }

  async deleteSupplierDepot(id: number): Promise<boolean> {
    const [used] = await db.select({ id: requisitions.id }).from(requisitions).where(eq(requisitions.supplierDepotId, id)).limit(1);
    const [usedByEpo] = await db.select({ id: emergencyPos.id }).from(emergencyPos).where(eq(emergencyPos.supplierDepotId, id)).limit(1);
    if (used || usedByEpo) throw new InUseError("This depot is used on existing orders, so it can't be deleted.");
    const result = await db.delete(supplierDepots).where(and(eq(supplierDepots.id, id), inArray(supplierDepots.supplierId, companySupplierIds())));
    return (result.rowCount ?? 0) > 0;
  }

  // Supplier Items operations
  async getSupplierItems(supplierId: number): Promise<SupplierItem[]> {
    return db.select().from(supplierItems).where(and(eq(supplierItems.supplierId, supplierId), inArray(supplierItems.supplierId, companySupplierIds())));
  }

  async getCatalogItemsPaginated(options: {
    limit?: number;
    offset?: number;
    search?: string;
  }): Promise<{
    data: (SupplierItem & { supplier: Supplier })[];
    meta: {
      total: number;
      hasMore: boolean;
      nextOffset: number | null;
    };
  }> {
    const limitVal = Math.min(100, Math.max(1, options.limit || 25));
    const offsetVal = Math.max(0, options.offset || 0);
    const search = options.search?.trim();
    const pattern = search ? likePattern(search) : '';

    // Build where conditions for search using proper parameterized queries
    const searchConditions = and(
      eq(suppliers.companyId, cid()),
      search
        ? or(
            sql`${supplierItems.itemName} ILIKE ${pattern} ESCAPE '\\'`,
            sql`${supplierItems.description} ILIKE ${pattern} ESCAPE '\\'`,
            sql`${suppliers.name} ILIKE ${pattern} ESCAPE '\\'`
          )
        : undefined
    );

    // Get total count - apply where before any other clauses
    const countResult = await (searchConditions
      ? db
          .select({ count: count() })
          .from(supplierItems)
          .innerJoin(suppliers, eq(supplierItems.supplierId, suppliers.id))
          .where(searchConditions)
      : db
          .select({ count: count() })
          .from(supplierItems)
          .innerJoin(suppliers, eq(supplierItems.supplierId, suppliers.id))
    );
    
    const total = Number(countResult[0]?.count || 0);

    // Get paginated results - apply where before orderBy/limit/offset
    // Using innerJoin to ensure we only get items with valid suppliers
    const results = await (searchConditions
      ? db
          .select({
            item: supplierItems,
            supplier: suppliers
          })
          .from(supplierItems)
          .innerJoin(suppliers, eq(supplierItems.supplierId, suppliers.id))
          .where(searchConditions)
          .orderBy(sql`lower(${supplierItems.itemName})`, supplierItems.unit, suppliers.name, supplierItems.id)
          .limit(limitVal)
          .offset(offsetVal)
      : db
          .select({
            item: supplierItems,
            supplier: suppliers
          })
          .from(supplierItems)
          .innerJoin(suppliers, eq(supplierItems.supplierId, suppliers.id))
          .orderBy(sql`lower(${supplierItems.itemName})`, supplierItems.unit, suppliers.name, supplierItems.id)
          .limit(limitVal)
          .offset(offsetVal)
    );
    
    const data = results.map(row => ({
      ...row.item,
      supplier: row.supplier!
    }));

    const hasMore = offsetVal + limitVal < total;
    const nextOffset = hasMore ? offsetVal + limitVal : null;

    return {
      data,
      meta: {
        total,
        hasMore,
        nextOffset
      }
    };
  }

  async createSupplierItem(item: InsertSupplierItem): Promise<SupplierItem> {
    if (!(await this.getSupplier(item.supplierId))) throw new NotInCompanyError('Supplier', item.supplierId);
    const [newItem] = await db.insert(supplierItems).values(item).returning();
    return newItem;
  }

  async updateSupplierItem(id: number, itemData: Partial<InsertSupplierItem>): Promise<SupplierItem | undefined> {
    // Clean the data to avoid timestamp issues
    const cleanedData = { ...itemData };
    
    // Remove any timestamp fields that might be causing issues
    delete (cleanedData as any).createdAt;
    delete (cleanedData as any).updatedAt;
    if (cleanedData.supplierId !== undefined && !(await this.getSupplier(cleanedData.supplierId))) {
      throw new NotInCompanyError('Supplier', cleanedData.supplierId);
    }
    
    const [updatedItem] = await db
      .update(supplierItems)
      .set({
        ...cleanedData,
        updatedAt: new Date()
      })
      .where(and(eq(supplierItems.id, id), inArray(supplierItems.supplierId, companySupplierIds())))
      .returning();
    return updatedItem;
  }

  async deleteSupplierItem(id: number): Promise<boolean> {
    const result = await db.delete(supplierItems).where(and(eq(supplierItems.id, id), inArray(supplierItems.supplierId, companySupplierIds())));
    return (result.rowCount ?? 0) > 0;
  }

  async getTopSuppliers(limit: number): Promise<{ supplierId: number, supplierName: string, orderCount: number, totalAmount: string }[]> {
    return db.select({
      supplierId: suppliers.id,
      supplierName: suppliers.name,
      orderCount: sql<number>`COUNT(${purchaseOrders.id})`,
      totalAmount: sql<string>`SUM(${purchaseOrders.totalAmount})::text`
    })
    .from(purchaseOrders)
    .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
    .innerJoin(suppliers, eq(requisitions.supplierId, suppliers.id))
    .where(and(eq(purchaseOrders.companyId, cid()), issuedPo()))
    .groupBy(suppliers.id, suppliers.name)
    .orderBy(desc(sql`SUM(${purchaseOrders.totalAmount})`))
    .limit(limit);
  }

  // Links a new supplier to every project of the company (enabled), in one statement.
  async linkSupplierToAllProjects(supplierId: number): Promise<void> {
    await db.execute(sql`
      INSERT INTO ${projectPreferredSuppliers} (project_id, supplier_id, is_enabled)
      SELECT p.id, ${supplierId}, true FROM ${projects} p
      WHERE p.company_id = ${cid()}
        AND EXISTS (SELECT 1 FROM ${suppliers} s WHERE s.id = ${supplierId} AND s.company_id = ${cid()})
        AND NOT EXISTS (SELECT 1 FROM ${projectPreferredSuppliers} pps WHERE pps.project_id = p.id AND pps.supplier_id = ${supplierId})
    `);
  }

  // Case-insensitive lookup used to stop duplicate supplier emails.
  async findSupplierByEmail(email: string, excludeId?: number): Promise<Supplier | undefined> {
    const [supplier] = await db.select().from(suppliers).where(and(
      eq(suppliers.companyId, cid()),
      sql`lower(${suppliers.email}) = ${email.trim().toLowerCase()}`,
      excludeId ? ne(suppliers.id, excludeId) : undefined,
    )).limit(1);
    return supplier;
  }

  // Supplier Audit Trail operations
  async createSupplierAuditTrail(data: InsertSupplierAuditTrail): Promise<SupplierAuditTrail> {
    const [auditEntry] = await db.insert(supplierAuditTrail).values(data).returning();
    return auditEntry;
  }

  async getSupplierAuditTrail(supplierId?: number, limit: number = 100): Promise<(SupplierAuditTrail & { user: { name: string; email: string }; supplier: { name: string } })[]> {
    const query = db
      .select({
        id: supplierAuditTrail.id,
        supplierId: supplierAuditTrail.supplierId,
        userId: supplierAuditTrail.userId,
        action: supplierAuditTrail.action,
        fieldChanged: supplierAuditTrail.fieldChanged,
        oldValue: supplierAuditTrail.oldValue,
        newValue: supplierAuditTrail.newValue,
        changeReason: supplierAuditTrail.changeReason,
        ipAddress: supplierAuditTrail.ipAddress,
        userAgent: supplierAuditTrail.userAgent,
        timestamp: supplierAuditTrail.timestamp,
        user: {
          name: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
          email: users.email
        },
        supplier: {
          name: suppliers.name
        }
      })
      .from(supplierAuditTrail)
      .innerJoin(users, eq(users.id, supplierAuditTrail.userId))
      .innerJoin(suppliers, eq(suppliers.id, supplierAuditTrail.supplierId))
      .where(supplierId
        ? and(eq(suppliers.companyId, cid()), eq(supplierAuditTrail.supplierId, supplierId))
        : eq(suppliers.companyId, cid()))
      .orderBy(desc(supplierAuditTrail.timestamp))
      .limit(limit);

    return await query;
  }
}
