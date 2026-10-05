import { users, projects, projectDeliveryAddresses, suppliers, supplierDepots, requisitions, requisitionItems, purchaseOrders, purchaseOrderAuditTrail, supplierItems, emailLogs, emailQueue, emailTracking, notifications, subcontractors, subcontractorCertifications, projectPreferredSuppliers, sessions, errorLogs, supplierAuditTrail, jobRoles, employees, certificationTypes, employeeCertifications, emergencyPos, vehicles, systemLogs, insuranceDocuments } from "@shared/schema";
import { db } from "./db";
import { eq, and, or, desc, sql, count, gte, lte, inArray, ilike } from "drizzle-orm";
import { format } from "date-fns";
import * as crypto from "crypto";
import ErrorLogger from "./errorLogger";
export class DatabaseStorage {
    // User operations
    async getUser(id) {
        try {
            const [user] = await db.select().from(users).where(eq(users.id, id));
            return user;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getUser', error instanceof Error ? error : new Error(String(error)), id, undefined, { id });
            throw error;
        }
    }
    async upsertUser(userData) {
        const [user] = await db
            .insert(users)
            .values(userData)
            .onConflictDoUpdate({
            target: users.id,
            set: {
                ...userData,
                updatedAt: new Date(),
            },
        })
            .returning();
        return user;
    }
    async getUsers() {
        const allUsers = await db.select().from(users);
        return allUsers;
    }
    async getUserByEmail(email) {
        try {
            const [user] = await db.select().from(users).where(eq(users.email, email));
            return user;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getUserByEmail', error instanceof Error ? error : new Error(String(error)), undefined, email, { email });
            throw error;
        }
    }
    async createUser(userData) {
        try {
            // Generate a random ID if one is not provided
            if (!userData.id) {
                userData.id = crypto.randomUUID();
            }
            const [user] = await db.insert(users).values(userData).returning();
            return user;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('createUser', error instanceof Error ? error : new Error(String(error)), userData.id, userData.email, { userData });
            throw error;
        }
    }
    async updateUser(id, userData) {
        const [updatedUser] = await db
            .update(users)
            .set({
            ...userData,
            updatedAt: new Date()
        })
            .where(eq(users.id, id))
            .returning();
        return updatedUser;
    }
    async deleteUser(id) {
        try {
            // Delete all related data before deleting the user
            // 1. Delete all notifications for this user
            await db.delete(notifications).where(eq(notifications.userId, id));
            // 2. Delete all email logs for this user
            await db.delete(emailLogs).where(eq(emailLogs.userId, id));
            // 3. Finally delete the user
            await db.delete(users).where(eq(users.id, id));
            return true;
        }
        catch (error) {
            console.error("Error deleting user:", error);
            return false;
        }
    }
    async getActiveSessions() {
        try {
            // Consider a user "online" if they sent a heartbeat in the last 2 minutes
            const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
            const activeUsers = await db
                .select({ id: users.id })
                .from(users)
                .where(and(gte(users.lastSeenAt, twoMinutesAgo), eq(users.isActive, true)));
            return activeUsers.map(u => u.id);
        }
        catch (error) {
            console.error("Error fetching active sessions:", error);
            await ErrorLogger.logDatabaseError('getActiveSessions', error instanceof Error ? error : new Error(String(error)), undefined, undefined, {});
            return [];
        }
    }
    async getOnlineUsers() {
        try {
            const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
            const activeUsers = await db
                .select({
                id: users.id,
                firstName: users.firstName,
                lastName: users.lastName,
                email: users.email,
            })
                .from(users)
                .where(and(gte(users.lastSeenAt, twoMinutesAgo), eq(users.isActive, true)));
            return activeUsers.map(u => ({
                id: u.id,
                name: u.firstName && u.lastName
                    ? `${u.firstName} ${u.lastName}`
                    : u.email ?? u.id,
            }));
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getOnlineUsers', error instanceof Error ? error : new Error(String(error)), undefined, undefined, {});
            throw error;
        }
    }
    async deleteUserSessions(userId) {
        try {
            // Delete sessions where the passport user matches, using JSONB query
            const deleted = await db
                .delete(sessions)
                .where(sql `${sessions.sess}->'passport'->>'user' = ${userId}`)
                .returning({ sid: sessions.sid });
            console.log(`Force logout: Deleted ${deleted.length} session(s) for user ${userId}`);
            return deleted.length;
        }
        catch (error) {
            console.error("Error deleting user sessions:", error);
            await ErrorLogger.logDatabaseError('deleteUserSessions', error instanceof Error ? error : new Error(String(error)), userId, undefined, {});
            throw error;
        }
    }
    async updateUserPassword(userId, newPassword) {
        console.log(`Updating password for user ID: ${userId}`);
        const [updatedUser] = await db
            .update(users)
            .set({
            password: newPassword,
            updatedAt: new Date()
        })
            .where(eq(users.id, userId))
            .returning();
        console.log("Password update result:", updatedUser ? "Success" : "Failed");
        return updatedUser;
    }
    // Email logs methods (enhanced for comprehensive logging)
    async createEmailLog(emailLogData) {
        const [emailLog] = await db
            .insert(emailLogs)
            .values({
            ...emailLogData,
            // Support both legacy and new field names
            entityId: emailLogData.entityId || emailLogData.relatedId,
        })
            .returning();
        return emailLog;
    }
    async getUserEmailLogs(userId, limit = 50) {
        return await db
            .select()
            .from(emailLogs)
            .where(eq(emailLogs.userId, userId))
            .orderBy(desc(emailLogs.sentAt))
            .limit(limit);
    }
    async getAllEmailLogs(limit = 100) {
        return await db
            .select()
            .from(emailLogs)
            .orderBy(desc(emailLogs.sentAt))
            .limit(limit);
    }
    // Project operations
    async getProjects() {
        return db.select().from(projects)
            .orderBy(desc(projects.createdAt))
            .limit(50); // Limit to 50 most recent projects for performance
    }
    async getProject(id) {
        const [project] = await db.select().from(projects).where(eq(projects.id, id));
        return project;
    }
    async createProject(project) {
        const [newProject] = await db.insert(projects).values(project).returning();
        // Create default collection delivery address for the new project
        await this.createProjectDeliveryAddress({
            projectId: newProject.id,
            name: 'Collection',
            description: 'Collect from supplier depot',
            isCollection: true,
            isDefault: false,
            sortOrder: 0,
        });
        return newProject;
    }
    async updateProject(id, project) {
        // Clean the data to avoid timestamp issues
        const cleanedData = { ...project };
        delete cleanedData.createdAt;
        delete cleanedData.updatedAt;
        const [updatedProject] = await db
            .update(projects)
            .set({ ...cleanedData, updatedAt: new Date() })
            .where(eq(projects.id, id))
            .returning();
        return updatedProject;
    }
    async deleteProject(id) {
        const result = await db.delete(projects).where(eq(projects.id, id));
        return (result.rowCount ?? 0) > 0;
    }
    // Project Delivery Address operations
    async getProjectDeliveryAddresses(projectId) {
        return db.select().from(projectDeliveryAddresses)
            .where(eq(projectDeliveryAddresses.projectId, projectId))
            .orderBy(projectDeliveryAddresses.isDefault);
    }
    async getProjectDeliveryAddress(id) {
        const [address] = await db.select().from(projectDeliveryAddresses)
            .where(eq(projectDeliveryAddresses.id, id));
        return address;
    }
    async createProjectDeliveryAddress(address) {
        // If this is a collection address, ensure only one collection per project
        if (address.isCollection) {
            await db.update(projectDeliveryAddresses)
                .set({ isCollection: false })
                .where(and(eq(projectDeliveryAddresses.projectId, address.projectId), eq(projectDeliveryAddresses.isCollection, true)));
        }
        // If this is set as default, remove default from other addresses
        if (address.isDefault) {
            await db.update(projectDeliveryAddresses)
                .set({ isDefault: false })
                .where(and(eq(projectDeliveryAddresses.projectId, address.projectId), eq(projectDeliveryAddresses.isDefault, true)));
        }
        const [newAddress] = await db.insert(projectDeliveryAddresses).values(address).returning();
        return newAddress;
    }
    async updateProjectDeliveryAddress(id, address) {
        // If setting as collection, remove collection from other addresses
        if (address.isCollection) {
            const currentAddress = await this.getProjectDeliveryAddress(id);
            if (currentAddress) {
                await db.update(projectDeliveryAddresses)
                    .set({ isCollection: false })
                    .where(and(eq(projectDeliveryAddresses.projectId, currentAddress.projectId), eq(projectDeliveryAddresses.isCollection, true)));
            }
        }
        // If setting as default, remove default from other addresses
        if (address.isDefault) {
            const currentAddress = await this.getProjectDeliveryAddress(id);
            if (currentAddress) {
                await db.update(projectDeliveryAddresses)
                    .set({ isDefault: false })
                    .where(and(eq(projectDeliveryAddresses.projectId, currentAddress.projectId), eq(projectDeliveryAddresses.isDefault, true)));
            }
        }
        const cleanedData = { ...address };
        delete cleanedData.createdAt;
        delete cleanedData.updatedAt;
        const [updatedAddress] = await db
            .update(projectDeliveryAddresses)
            .set({ ...cleanedData, updatedAt: new Date() })
            .where(eq(projectDeliveryAddresses.id, id))
            .returning();
        return updatedAddress;
    }
    async deleteProjectDeliveryAddress(id) {
        const result = await db.delete(projectDeliveryAddresses).where(eq(projectDeliveryAddresses.id, id));
        return (result.rowCount ?? 0) > 0;
    }
    // Supplier operations
    async getSuppliers() {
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
            .orderBy(desc(suppliers.createdAt))
            .limit(100);
        return results.map(r => ({
            ...r.supplier,
            createdBy: r.createdByUser ? {
                id: r.createdByUser.id,
                firstName: r.createdByUser.firstName || '',
                lastName: r.createdByUser.lastName || '',
                email: r.createdByUser.email || '',
            } : null,
        }));
    }
    async searchSuppliers(searchTerm) {
        // Search suppliers by name, email, or item names/descriptions
        const searchTerms = searchTerm.toLowerCase().split(' ').filter(k => k.length > 0);
        if (searchTerms.length === 0) {
            return this.getSuppliers(); // Return all suppliers if no search terms
        }
        // Use a subquery to find supplier IDs that have items matching the search
        const supplierIds = db
            .selectDistinct({ supplierId: supplierItems.supplierId })
            .from(supplierItems)
            .where(or(...searchTerms.map(term => or(sql `LOWER(${supplierItems.itemName}) LIKE ${'%' + term + '%'}`, sql `LOWER(${supplierItems.description}) LIKE ${'%' + term + '%'}`))));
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
            .where(or(inArray(suppliers.id, supplierIds), 
        // Also search supplier name and email directly
        ...searchTerms.map(term => or(sql `LOWER(${suppliers.name}) LIKE ${'%' + term + '%'}`, sql `LOWER(${suppliers.email}) LIKE ${'%' + term + '%'}`))))
            .orderBy(desc(suppliers.createdAt))
            .limit(100);
        return results.map(r => ({
            ...r.supplier,
            createdBy: r.createdByUser ? {
                id: r.createdByUser.id,
                firstName: r.createdByUser.firstName || '',
                lastName: r.createdByUser.lastName || '',
                email: r.createdByUser.email || '',
            } : null,
        }));
    }
    async getSupplier(id) {
        const [supplier] = await db.select().from(suppliers).where(eq(suppliers.id, id));
        return supplier;
    }
    async createSupplier(supplier) {
        const [newSupplier] = await db.insert(suppliers).values(supplier).returning();
        return newSupplier;
    }
    async updateSupplier(id, supplier, auditData) {
        // Get the original supplier for audit trail
        const originalSupplier = await this.getSupplier(id);
        if (!originalSupplier)
            return undefined;
        // Clean the data to avoid timestamp issues
        const cleanedData = { ...supplier };
        delete cleanedData.createdAt;
        delete cleanedData.updatedAt;
        const [updatedSupplier] = await db
            .update(suppliers)
            .set({ ...cleanedData, updatedAt: new Date() })
            .where(eq(suppliers.id, id))
            .returning();
        // Create audit trail entries for each changed field
        if (updatedSupplier && auditData) {
            const auditPromises = [];
            for (const [field, newValue] of Object.entries(cleanedData)) {
                const oldValue = originalSupplier[field];
                if (oldValue !== newValue) {
                    auditPromises.push(this.createSupplierAuditTrail({
                        supplierId: id,
                        userId: auditData.userId,
                        action: 'updated',
                        fieldChanged: field,
                        oldValue: String(oldValue || ''),
                        newValue: String(newValue || ''),
                        changeReason: auditData.changeReason,
                        ipAddress: auditData.ipAddress,
                        userAgent: auditData.userAgent,
                    }));
                }
            }
            await Promise.all(auditPromises);
        }
        // Update the main depot if supplier contact details changed
        if (updatedSupplier && (supplier.address || supplier.email || supplier.phone || supplier.contactPerson)) {
            const mainDepot = await db.select().from(supplierDepots)
                .where(and(eq(supplierDepots.supplierId, id), eq(supplierDepots.isMain, true)))
                .limit(1);
            if (mainDepot.length > 0) {
                await db.update(supplierDepots)
                    .set({
                    address: supplier.address || mainDepot[0].address,
                    email: supplier.email || mainDepot[0].email,
                    phone: supplier.phone || mainDepot[0].phone,
                    contactPerson: supplier.contactPerson || mainDepot[0].contactPerson,
                    updatedAt: new Date(),
                })
                    .where(eq(supplierDepots.id, mainDepot[0].id));
            }
        }
        return updatedSupplier;
    }
    async deleteSupplier(id, confirmed = false) {
        // Check if supplier has any requisitions or purchase orders
        const existingRequisitions = await db.select().from(requisitions).where(eq(requisitions.supplierId, id));
        const existingPurchaseOrders = await db.select({ count: sql `count(*)` })
            .from(purchaseOrders)
            .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
            .where(eq(requisitions.supplierId, id));
        const totalRequisitions = existingRequisitions.length;
        const totalPurchaseOrders = existingPurchaseOrders[0]?.count || 0;
        // If there are linked records and not confirmed, require confirmation
        if ((totalRequisitions > 0 || totalPurchaseOrders > 0) && !confirmed) {
            const items = [];
            if (totalRequisitions > 0)
                items.push(`${totalRequisitions} requisition${totalRequisitions > 1 ? 's' : ''}`);
            if (totalPurchaseOrders > 0)
                items.push(`${totalPurchaseOrders} purchase order${totalPurchaseOrders > 1 ? 's' : ''}`);
            return {
                success: false,
                requiresConfirmation: true,
                message: `Deleting this supplier will also delete ${items.join(' and ')}. Are you sure you want to continue?`
            };
        }
        // If confirmed or no linked records, proceed with cascade deletion
        if (confirmed && totalRequisitions > 0) {
            // Delete purchase orders first (they reference requisitions)
            const requisitionIds = existingRequisitions.map(r => r.id);
            await db.delete(purchaseOrders).where(inArray(purchaseOrders.requisitionId, requisitionIds));
            // Delete requisition items
            await db.delete(requisitionItems).where(inArray(requisitionItems.requisitionId, requisitionIds));
            // Delete requisitions
            await db.delete(requisitions).where(eq(requisitions.supplierId, id));
        }
        // Delete supplier items and depots
        await db.delete(supplierItems).where(eq(supplierItems.supplierId, id));
        await db.delete(supplierDepots).where(eq(supplierDepots.supplierId, id));
        // Finally delete the supplier
        const result = await db.delete(suppliers).where(eq(suppliers.id, id));
        return { success: (result.rowCount ?? 0) > 0 };
    }
    // Supplier merge operations
    async getMergePreview(supplierId) {
        const [reqCount] = await db.select({ count: sql `count(*)` }).from(requisitions).where(eq(requisitions.supplierId, supplierId));
        const [poCount] = await db.select({ count: sql `count(*)` }).from(purchaseOrders)
            .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
            .where(eq(requisitions.supplierId, supplierId));
        const [itemCount] = await db.select({ count: sql `count(*)` }).from(supplierItems).where(eq(supplierItems.supplierId, supplierId));
        const [depotCount] = await db.select({ count: sql `count(*)` }).from(supplierDepots).where(eq(supplierDepots.supplierId, supplierId));
        return {
            requisitions: reqCount.count,
            purchaseOrders: poCount.count,
            items: itemCount.count,
            depots: depotCount.count,
        };
    }
    async mergeSuppliers(keepSupplierId, transferSupplierId) {
        // Get the transferred supplier's details before deletion
        const transferredSupplier = await this.getSupplier(transferSupplierId);
        if (!transferredSupplier) {
            throw new Error("Transferred supplier not found");
        }
        // Get the main depot from the transferred supplier to preserve as additional branch
        const transferredMainDepot = await db.select().from(supplierDepots)
            .where(and(eq(supplierDepots.supplierId, transferSupplierId), eq(supplierDepots.isMain, true)))
            .limit(1);
        // Step 1: Update all requisitions to point to kept supplier
        await db.update(requisitions)
            .set({ supplierId: keepSupplierId })
            .where(eq(requisitions.supplierId, transferSupplierId));
        // Step 2: Transfer supplier items to kept supplier
        await db.update(supplierItems)
            .set({ supplierId: keepSupplierId })
            .where(eq(supplierItems.supplierId, transferSupplierId));
        // Step 3: Transfer all non-main depots to the kept supplier
        await db.update(supplierDepots)
            .set({ supplierId: keepSupplierId, isMain: false })
            .where(and(eq(supplierDepots.supplierId, transferSupplierId), eq(supplierDepots.isMain, false)));
        // Step 4: If the transferred supplier had a main depot, preserve it as an additional branch
        // Use idempotent approach: check if branch already exists before creating
        if (transferredMainDepot.length > 0) {
            const mainDepot = transferredMainDepot[0];
            const formerHQName = `Former HQ - ${transferredSupplier.name}`;
            // Check if this branch was already created (idempotent for retries)
            const existingFormerHQ = await db.select().from(supplierDepots)
                .where(and(eq(supplierDepots.supplierId, keepSupplierId), eq(supplierDepots.name, formerHQName)))
                .limit(1);
            // Only create the new branch if it doesn't already exist
            if (existingFormerHQ.length === 0) {
                await db.insert(supplierDepots).values({
                    supplierId: keepSupplierId,
                    name: formerHQName,
                    address: mainDepot.address,
                    email: mainDepot.email,
                    phone: mainDepot.phone,
                    contactPerson: mainDepot.contactPerson,
                    isMain: false,
                });
            }
            // Delete the original main depot after successful creation
            await db.delete(supplierDepots).where(eq(supplierDepots.id, mainDepot.id));
        }
        // Step 5: Delete the transferred supplier (cascading cleanup of any remaining depots)
        await db.delete(suppliers).where(eq(suppliers.id, transferSupplierId));
    }
    // Supplier Depot operations
    async getSupplierDepots(supplierId) {
        return db.select().from(supplierDepots)
            .where(eq(supplierDepots.supplierId, supplierId))
            .orderBy(supplierDepots.name);
    }
    async getSupplierDepot(id) {
        const [depot] = await db.select().from(supplierDepots).where(eq(supplierDepots.id, id));
        return depot;
    }
    async createSupplierDepot(depot) {
        const [newDepot] = await db.insert(supplierDepots).values(depot).returning();
        return newDepot;
    }
    async updateSupplierDepot(id, depot) {
        // Clean the data to avoid timestamp issues
        const cleanedData = { ...depot };
        delete cleanedData.createdAt;
        delete cleanedData.updatedAt;
        const [updatedDepot] = await db
            .update(supplierDepots)
            .set({ ...cleanedData, updatedAt: new Date() })
            .where(eq(supplierDepots.id, id))
            .returning();
        return updatedDepot;
    }
    async deleteSupplierDepot(id) {
        const result = await db.delete(supplierDepots).where(eq(supplierDepots.id, id));
        return (result.rowCount ?? 0) > 0;
    }
    // Supplier Items operations
    async getSupplierItems(supplierId) {
        return db.select().from(supplierItems).where(eq(supplierItems.supplierId, supplierId));
    }
    async getSupplierItem(id) {
        const [item] = await db.select().from(supplierItems).where(eq(supplierItems.id, id));
        return item;
    }
    async getAllSupplierItemsWithSupplier() {
        const results = await db
            .select({
            item: supplierItems,
            supplier: suppliers
        })
            .from(supplierItems)
            .leftJoin(suppliers, eq(supplierItems.supplierId, suppliers.id))
            .orderBy(suppliers.name, supplierItems.itemName);
        return results.map(row => ({
            ...row.item,
            supplier: row.supplier
        }));
    }
    async getCatalogItemsPaginated(options) {
        const limitVal = options.limit || 25;
        const offsetVal = options.offset || 0;
        const search = options.search?.trim();
        // Build where conditions for search using proper parameterized queries
        const searchConditions = search
            ? or(ilike(supplierItems.itemName, `%${search}%`), ilike(supplierItems.description, `%${search}%`), ilike(suppliers.name, `%${search}%`))
            : undefined;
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
                .innerJoin(suppliers, eq(supplierItems.supplierId, suppliers.id)));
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
                .orderBy(suppliers.name, supplierItems.itemName)
                .limit(limitVal)
                .offset(offsetVal)
            : db
                .select({
                item: supplierItems,
                supplier: suppliers
            })
                .from(supplierItems)
                .innerJoin(suppliers, eq(supplierItems.supplierId, suppliers.id))
                .orderBy(suppliers.name, supplierItems.itemName)
                .limit(limitVal)
                .offset(offsetVal));
        const data = results.map(row => ({
            ...row.item,
            supplier: row.supplier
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
    async createSupplierItem(item) {
        const [newItem] = await db.insert(supplierItems).values(item).returning();
        return newItem;
    }
    async updateSupplierItem(id, itemData) {
        // Clean the data to avoid timestamp issues
        const cleanedData = { ...itemData };
        // Remove any timestamp fields that might be causing issues
        delete cleanedData.createdAt;
        delete cleanedData.updatedAt;
        const [updatedItem] = await db
            .update(supplierItems)
            .set({
            ...cleanedData,
            updatedAt: new Date()
        })
            .where(eq(supplierItems.id, id))
            .returning();
        return updatedItem;
    }
    async deleteSupplierItem(id) {
        const result = await db.delete(supplierItems).where(eq(supplierItems.id, id));
        return (result.rowCount ?? 0) > 0;
    }
    // Requisition operations
    // Get requisitions by user
    async getRequisitionsByUser(userId) {
        return db.select().from(requisitions)
            .where(eq(requisitions.requestedById, userId))
            .orderBy(desc(requisitions.createdAt));
    }
    async getRequisitions() {
        return db.select().from(requisitions)
            .orderBy(desc(requisitions.createdAt));
        // Removed limit to show all requisitions
    }
    async getRequisitionsPaginated(options) {
        const { page = 1, pageSize = 50, status, projectId, search, userId } = options;
        const offset = (page - 1) * pageSize;
        // Build base query with filters
        let baseQuery = db.select().from(requisitions);
        let countQuery = db.select({ count: sql `COUNT(*)` }).from(requisitions);
        // Apply filters
        const conditions = [];
        if (userId) {
            conditions.push(eq(requisitions.requestedById, userId));
        }
        if (status) {
            conditions.push(sql `LOWER(${requisitions.status}) = ${status.toLowerCase()}`);
        }
        if (projectId) {
            conditions.push(eq(requisitions.projectId, projectId));
        }
        if (search) {
            conditions.push(sql `LOWER(${requisitions.requisitionNumber}) LIKE ${`%${search.toLowerCase()}%`}`);
        }
        // Apply conditions to both queries
        if (conditions.length > 0) {
            const combinedConditions = and(...conditions);
            baseQuery = baseQuery.where(combinedConditions);
            countQuery = countQuery.where(combinedConditions);
        }
        // Execute paginated query
        const paginatedRequisitions = await baseQuery
            .orderBy(desc(requisitions.createdAt))
            .limit(pageSize)
            .offset(offset);
        // Get total count
        const [{ count: totalCount }] = await countQuery;
        // Get status counts (applying same filters except status filter)
        const statusConditions = [];
        if (userId) {
            statusConditions.push(eq(requisitions.requestedById, userId));
        }
        if (projectId) {
            statusConditions.push(eq(requisitions.projectId, projectId));
        }
        if (search) {
            statusConditions.push(sql `LOWER(${requisitions.requisitionNumber}) LIKE ${`%${search.toLowerCase()}%`}`);
        }
        let statusCountQuery = db
            .select({
            status: requisitions.status,
            count: sql `COUNT(*)`
        })
            .from(requisitions)
            .groupBy(requisitions.status);
        if (statusConditions.length > 0) {
            const combinedStatusConditions = and(...statusConditions);
            statusCountQuery = statusCountQuery.where(combinedStatusConditions);
        }
        const statusResults = await statusCountQuery;
        // Build status counts object
        const statusCounts = {
            pending: 0,
            contracts_approved: 0,
            financial_controller_approved: 0,
            approved: 0,
            rejected: 0,
            cancelled: 0,
            all: totalCount
        };
        statusResults.forEach(result => {
            const normalizedStatus = result.status.toLowerCase();
            const count = Number(result.count) || 0;
            if (normalizedStatus === 'pending') {
                statusCounts.pending = count;
            }
            else if (normalizedStatus === 'contracts_approved') {
                statusCounts.contracts_approved = count;
            }
            else if (normalizedStatus === 'financial_controller_approved') {
                statusCounts.financial_controller_approved = count;
            }
            else if (normalizedStatus === 'approved' || normalizedStatus === 'processed') {
                statusCounts.approved += count;
            }
            else if (normalizedStatus === 'rejected' || normalizedStatus === 'denied') {
                statusCounts.rejected += count;
            }
            else if (normalizedStatus === 'cancelled') {
                statusCounts.cancelled = count;
            }
        });
        return {
            requisitions: paginatedRequisitions,
            totalCount,
            statusCounts
        };
    }
    async getRequisition(id) {
        const [requisition] = await db.select().from(requisitions).where(eq(requisitions.id, id));
        // If requisition has a depot, fetch it and add it to the response
        if (requisition && requisition.supplierDepotId) {
            try {
                const depot = await this.getSupplierDepot(requisition.supplierDepotId);
                // Add depot to requisition object
                requisition.depot = depot;
            }
            catch (error) {
                console.error(`Error fetching depot ${requisition.supplierDepotId}:`, error);
            }
        }
        return requisition;
    }
    async getRequisitionByNumber(number) {
        const [requisition] = await db.select().from(requisitions).where(eq(requisitions.requisitionNumber, number));
        return requisition;
    }
    async createRequisition(requisitionData, items) {
        try {
            // Validate foreign key constraints before attempting insertion
            console.log("Validating foreign key constraints for requisition creation:", {
                projectId: requisitionData.projectId,
                supplierId: requisitionData.supplierId,
                supplierDepotId: requisitionData.supplierDepotId,
                projectDeliveryAddressId: requisitionData.projectDeliveryAddressId,
                requestedById: requisitionData.requestedById
            });
            // Check if project exists
            if (requisitionData.projectId) {
                const project = await this.getProject(requisitionData.projectId);
                if (!project) {
                    throw new Error(`Project with ID ${requisitionData.projectId} does not exist`);
                }
            }
            // Check if supplier exists
            if (requisitionData.supplierId) {
                const supplier = await this.getSupplier(requisitionData.supplierId);
                if (!supplier) {
                    throw new Error(`Supplier with ID ${requisitionData.supplierId} does not exist`);
                }
            }
            // Check if subcontractor exists
            if (requisitionData.subcontractorId) {
                const subcontractor = await this.getSubcontractor(requisitionData.subcontractorId);
                if (!subcontractor) {
                    throw new Error(`Subcontractor with ID ${requisitionData.subcontractorId} does not exist`);
                }
            }
            // Check if user exists and store their name for historical purposes
            if (requisitionData.requestedById) {
                const user = await this.getUser(requisitionData.requestedById);
                if (!user) {
                    throw new Error(`User with ID ${requisitionData.requestedById} does not exist`);
                }
                // Store user's full name for historical purposes (in case user is deleted later)
                const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
                requisitionData.requestedByName = userName;
            }
            // Check if supplier depot exists (optional field, -1 means no selection)
            if (requisitionData.supplierDepotId && requisitionData.supplierDepotId > 0) {
                const depot = await this.getSupplierDepot(requisitionData.supplierDepotId);
                if (!depot) {
                    throw new Error(`Supplier depot with ID ${requisitionData.supplierDepotId} does not exist`);
                }
            }
            else if (requisitionData.supplierDepotId === -1) {
                // Convert -1 to null for database storage
                requisitionData.supplierDepotId = null;
                console.log("Converted supplierDepotId from -1 to null");
            }
            // Check if project delivery address exists (optional field, -1 means no selection)
            if (requisitionData.projectDeliveryAddressId && requisitionData.projectDeliveryAddressId > 0) {
                const deliveryAddress = await this.getProjectDeliveryAddress(requisitionData.projectDeliveryAddressId);
                if (!deliveryAddress) {
                    throw new Error(`Project delivery address with ID ${requisitionData.projectDeliveryAddressId} does not exist`);
                }
            }
            else if (requisitionData.projectDeliveryAddressId === -1) {
                // Convert -1 to null for database storage
                requisitionData.projectDeliveryAddressId = null;
                console.log("Converted projectDeliveryAddressId from -1 to null");
            }
            console.log("All foreign key constraints validated successfully");
            // Generate requisition number: REQ-YYYY-XXXX
            const year = new Date().getFullYear();
            const [{ max }] = await db.select({
                max: sql `MAX(SUBSTRING(${requisitions.requisitionNumber} FROM '[0-9]+$')::integer)`
            }).from(requisitions).where(sql `${requisitions.requisitionNumber} LIKE ${'REQ-' + year + '-%'}`);
            const sequence = max ? parseInt(max) + 1 : 1;
            const requisitionNumber = `REQ-${year}-${sequence.toString().padStart(4, '0')}`;
            console.log(`Generated requisition number: ${requisitionNumber}`);
            // Insert requisition (no transaction support in neon-http)
            const [newRequisition] = await db
                .insert(requisitions)
                .values({
                ...requisitionData,
                requisitionNumber
            })
                .returning();
            // Insert requisition items
            if (items.length > 0) {
                await db
                    .insert(requisitionItems)
                    .values(items.map(item => ({
                    ...item,
                    requisitionId: newRequisition.id,
                    quantity: String(item.quantity),
                    unitPrice: String(item.unitPrice),
                    totalPrice: String(item.totalPrice || "0")
                })));
            }
            console.log("Requisition created successfully:", newRequisition);
            return newRequisition;
        }
        catch (error) {
            console.error("Database error creating requisition:", error);
            console.error("Error details:", {
                message: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : 'No stack trace',
                constraintViolation: error instanceof Error ? error.message.includes('constraint') || error.message.includes('violates') || error.message.includes('foreign key') : false
            });
            // Enhanced error logging for constraint violations
            let enhancedErrorMessage = error instanceof Error ? error.message : String(error);
            if (enhancedErrorMessage.includes('constraint') || enhancedErrorMessage.includes('violates') || enhancedErrorMessage.includes('foreign key')) {
                enhancedErrorMessage = `Database constraint violation: ${enhancedErrorMessage}. Validation data: ${JSON.stringify({
                    projectId: requisitionData.projectId,
                    supplierId: requisitionData.supplierId,
                    supplierDepotId: requisitionData.supplierDepotId,
                    projectDeliveryAddressId: requisitionData.projectDeliveryAddressId,
                    requestedById: requisitionData.requestedById
                })}`;
            }
            await ErrorLogger.logDatabaseError('createRequisition', new Error(enhancedErrorMessage), requisitionData.requestedById ?? undefined, undefined, { requisitionData, items });
            throw error;
        }
    }
    async updateRequisition(id, requisitionData) {
        const [updatedRequisition] = await db
            .update(requisitions)
            .set({ ...requisitionData, updatedAt: new Date() })
            .where(eq(requisitions.id, id))
            .returning();
        return updatedRequisition;
    }
    async getRequisitionItems(requisitionId) {
        return db
            .select()
            .from(requisitionItems)
            .where(eq(requisitionItems.requisitionId, requisitionId))
            .orderBy(requisitionItems.id);
    }
    async createRequisitionItems(requisitionId, items) {
        if (items.length > 0) {
            await db
                .insert(requisitionItems)
                .values(items.map(item => ({
                ...item,
                requisitionId,
                quantity: String(item.quantity),
                unitPrice: String(item.unitPrice),
                totalPrice: String(item.totalPrice || "0")
            })));
        }
    }
    async deleteRequisitionItems(requisitionId) {
        await db
            .delete(requisitionItems)
            .where(eq(requisitionItems.requisitionId, requisitionId));
    }
    // Purchase Order operations
    async getPurchaseOrders() {
        const poList = await db.select().from(purchaseOrders)
            .orderBy(desc(purchaseOrders.createdAt));
        return poList;
    }
    async getPurchaseOrdersEnriched() {
        const results = await db
            .select({
            po: purchaseOrders,
            requisitionId_r: requisitions.id,
            requisitionNumber: requisitions.requisitionNumber,
            requestedById: requisitions.requestedById,
            supplierDepotId: requisitions.supplierDepotId,
            worksType: requisitions.worksType,
            projectId: projects.id,
            projectName: projects.name,
            projectContractNumber: projects.contractNumber,
            supplierId: suppliers.id,
            supplierName: suppliers.name,
            depotId: supplierDepots.id,
            depotName: supplierDepots.name,
            depotEmail: supplierDepots.email,
        })
            .from(purchaseOrders)
            .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
            .innerJoin(projects, eq(requisitions.projectId, projects.id))
            .innerJoin(suppliers, eq(requisitions.supplierId, suppliers.id))
            .leftJoin(supplierDepots, eq(requisitions.supplierDepotId, supplierDepots.id))
            .orderBy(desc(purchaseOrders.createdAt));
        const approverIds = Array.from(new Set(results.map(r => r.po.approvedById).filter(Boolean)));
        let approverMap = new Map();
        if (approverIds.length > 0) {
            const approverUsers = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email }).from(users).where(inArray(users.id, approverIds));
            approverMap = new Map(approverUsers.map(u => [
                u.id,
                u.firstName && u.lastName ? `${u.firstName} ${u.lastName}`.trim() : u.email
            ]));
        }
        return results.map(row => ({
            ...row.po,
            depot: row.depotId ? { id: row.depotId, name: row.depotName, email: row.depotEmail } : null,
            supplier: { id: row.supplierId, name: row.supplierName },
            project: { id: row.projectId, name: row.projectName, contractNumber: row.projectContractNumber },
            requisition: { id: row.requisitionId_r, requisitionNumber: row.requisitionNumber, requestedById: row.requestedById, supplierDepotId: row.supplierDepotId, worksType: row.worksType },
            approvedByName: row.po.approvedById ? approverMap.get(row.po.approvedById) || null : null,
        }));
    }
    async getPurchaseOrder(id) {
        const [purchaseOrder] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, id));
        // If purchase order exists, get the related requisition and depot information
        if (purchaseOrder) {
            try {
                const requisition = await this.getRequisition(purchaseOrder.requisitionId);
                if (requisition && requisition.supplierDepotId) {
                    const depot = await this.getSupplierDepot(requisition.supplierDepotId);
                    // Add depot to purchase order object
                    purchaseOrder.depot = depot;
                }
            }
            catch (error) {
                console.error(`Error fetching depot for purchase order ${id}:`, error);
            }
        }
        return purchaseOrder;
    }
    async getPurchaseOrderByNumber(poNumber) {
        const [purchaseOrder] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.poNumber, poNumber));
        return purchaseOrder;
    }
    async createPurchaseOrder(purchaseOrderData) {
        let poNumber = purchaseOrderData.poNumber;
        // If no PO number provided, generate one automatically with retry for race conditions
        if (!poNumber) {
            const year = new Date().getFullYear();
            const maxAttempts = 5;
            for (let attempt = 0; attempt < maxAttempts; attempt++) {
                const [{ max }] = await db.select({
                    max: sql `MAX(SUBSTRING(${purchaseOrders.poNumber} FROM '[0-9]+$')::integer)`
                }).from(purchaseOrders).where(sql `${purchaseOrders.poNumber} LIKE ${'PO-' + year + '-%'}`);
                const baseSequence = max ? parseInt(max) + 1 : 1;
                const sequence = baseSequence + attempt;
                poNumber = `PO-${year}-${sequence.toString().padStart(5, '0')}`;
                const existingPO = await this.getPurchaseOrderByNumber(poNumber);
                if (!existingPO)
                    break;
                if (attempt === maxAttempts - 1) {
                    throw new Error(`Unable to generate a unique PO number after ${maxAttempts} attempts. Please try again.`);
                }
            }
        }
        else {
            // Check if manually-provided PO number already exists
            const existingPO = await this.getPurchaseOrderByNumber(poNumber);
            if (existingPO) {
                throw new Error(`Purchase Order number ${poNumber} already exists. Please use a different PO number.`);
            }
        }
        const [newPurchaseOrder] = await db
            .insert(purchaseOrders)
            .values({
            ...purchaseOrderData,
            poNumber,
        })
            .returning();
        return newPurchaseOrder;
    }
    async updatePurchaseOrder(id, purchaseOrderData) {
        const [updatedPurchaseOrder] = await db
            .update(purchaseOrders)
            .set({
            ...purchaseOrderData,
            updatedAt: new Date()
        })
            .where(eq(purchaseOrders.id, id))
            .returning();
        return updatedPurchaseOrder;
    }
    async deletePurchaseOrder(id, deletionReason, userInfo) {
        try {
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
            // Delete the purchase order
            const result = await db
                .delete(purchaseOrders)
                .where(eq(purchaseOrders.id, id))
                .returning();
            // If deletion was successful, revert the requisition status back to 'pending'
            if (result.length > 0 && requisition) {
                await db
                    .update(requisitions)
                    .set({
                    status: 'pending',
                    updatedAt: new Date()
                })
                    .where(eq(requisitions.id, purchaseOrder.requisitionId));
            }
            return result.length > 0;
        }
        catch (error) {
            console.error('Error deleting purchase order:', error);
            return false;
        }
    }
    async getPurchaseOrderByRequisition(requisitionId) {
        const [purchaseOrder] = await db
            .select()
            .from(purchaseOrders)
            .where(eq(purchaseOrders.requisitionId, requisitionId));
        // If purchase order exists, get the related requisition and depot information
        if (purchaseOrder) {
            try {
                const requisition = await this.getRequisition(purchaseOrder.requisitionId);
                if (requisition && requisition.supplierDepotId) {
                    const depot = await this.getSupplierDepot(requisition.supplierDepotId);
                    // Add depot to purchase order object
                    purchaseOrder.depot = depot;
                }
            }
            catch (error) {
                console.error(`Error fetching depot for purchase order by requisition ${requisitionId}:`, error);
            }
        }
        return purchaseOrder;
    }
    // Purchase Order Audit Trail operations
    async createPurchaseOrderAuditTrail(auditTrail) {
        const [newAuditTrail] = await db
            .insert(purchaseOrderAuditTrail)
            .values(auditTrail)
            .returning();
        return newAuditTrail;
    }
    async getPurchaseOrderAuditTrail(poNumber) {
        const query = db
            .select()
            .from(purchaseOrderAuditTrail)
            .orderBy(desc(purchaseOrderAuditTrail.timestamp));
        if (poNumber) {
            return query.where(eq(purchaseOrderAuditTrail.poNumber, poNumber));
        }
        return query.limit(100); // Return last 100 entries if no specific PO number
    }
    // Report operations
    async getProjectExpenditures() {
        return db.select({
            projectId: projects.id,
            projectName: projects.name,
            totalAmount: sql `SUM(${purchaseOrders.totalAmount})::text`
        })
            .from(purchaseOrders)
            .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
            .innerJoin(projects, eq(requisitions.projectId, projects.id))
            .groupBy(projects.id, projects.name)
            .orderBy(desc(sql `SUM(${purchaseOrders.totalAmount})`));
    }
    async getRequisitionsByStatus() {
        return db.select({
            status: requisitions.status,
            count: sql `COUNT(*)`
        })
            .from(requisitions)
            .groupBy(requisitions.status);
    }
    async getTopSuppliers(limit) {
        return db.select({
            supplierId: suppliers.id,
            supplierName: suppliers.name,
            orderCount: sql `COUNT(${purchaseOrders.id})`,
            totalAmount: sql `SUM(${purchaseOrders.totalAmount})::text`
        })
            .from(purchaseOrders)
            .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
            .innerJoin(suppliers, eq(requisitions.supplierId, suppliers.id))
            .groupBy(suppliers.id, suppliers.name)
            .orderBy(desc(sql `SUM(${purchaseOrders.totalAmount})`))
            .limit(limit);
    }
    async getTopProjectsBySpend(limit = 5) {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
        const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
        const result = await db.execute(sql `
      SELECT
        p.id as project_id,
        p.name as project_name,
        COALESCE(SUM(CAST(po.total_amount AS NUMERIC)), 0) as total_spend
      FROM projects p
      LEFT JOIN requisitions r ON r.project_id = p.id
      LEFT JOIN purchase_orders po ON po.requisition_id = r.id
        AND po.issue_date >= ${monthStart}
        AND po.issue_date <= ${monthEnd}
      GROUP BY p.id, p.name
      HAVING COALESCE(SUM(CAST(po.total_amount AS NUMERIC)), 0) > 0
      ORDER BY total_spend DESC
      LIMIT ${limit}
    `);
        return result.rows.map((row) => ({
            projectId: Number(row.project_id),
            projectName: row.project_name,
            totalSpend: Number(row.total_spend),
        }));
    }
    async getMonthlyPurchaseTrend() {
        return db.select({
            month: sql `TO_CHAR(${purchaseOrders.issueDate}, 'YYYY-MM')`,
            totalAmount: sql `SUM(${purchaseOrders.totalAmount})::text`,
            orderCount: sql `COUNT(*)`
        })
            .from(purchaseOrders)
            .groupBy(sql `TO_CHAR(${purchaseOrders.issueDate}, 'YYYY-MM')`)
            .orderBy(sql `TO_CHAR(${purchaseOrders.issueDate}, 'YYYY-MM')`);
    }
    async getUserExpenditures() {
        return db.select({
            userId: users.id,
            userName: sql `CONCAT(${users.firstName}, ' ', ${users.lastName})`,
            totalAmount: sql `SUM(${requisitions.totalAmount})::text`,
            requisitionCount: sql `COUNT(${requisitions.id})`
        })
            .from(requisitions)
            .innerJoin(users, eq(requisitions.requestedById, users.id))
            .where(eq(requisitions.status, 'approved'))
            .groupBy(users.id, users.firstName, users.lastName)
            .orderBy(desc(sql `SUM(${requisitions.totalAmount})`));
    }
    // Notification operations
    async getNotifications(userId, limit = 50) {
        return await db
            .select()
            .from(notifications)
            .where(eq(notifications.userId, userId))
            .orderBy(desc(notifications.createdAt))
            .limit(limit);
    }
    async getUnreadNotificationCount(userId) {
        const result = await db
            .select({ count: count(notifications.id) })
            .from(notifications)
            .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
        return result[0]?.count || 0;
    }
    async createNotification(notificationData) {
        const [notification] = await db
            .insert(notifications)
            .values(notificationData)
            .returning();
        // Broadcast real-time update for notification creation
        const broadcast = global.broadcast;
        if (broadcast) {
            broadcast({
                type: 'notification_created',
                data: {
                    userId: notification.userId,
                    type: notification.type,
                    message: notification.message
                }
            });
        }
        return notification;
    }
    async markNotificationAsRead(notificationId, userId) {
        const result = await db
            .update(notifications)
            .set({
            isRead: true,
            readAt: new Date()
        })
            .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
            .returning();
        return result.length > 0;
    }
    async markAllNotificationsAsRead(userId) {
        const result = await db
            .update(notifications)
            .set({
            isRead: true,
            readAt: new Date()
        })
            .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))
            .returning();
        return result.length > 0;
    }
    async deleteNotification(notificationId, userId) {
        const result = await db
            .delete(notifications)
            .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
            .returning();
        return result.length > 0;
    }
    // Subcontractor operations
    async getSubcontractors() {
        return await db.select().from(subcontractors).orderBy(subcontractors.name);
    }
    async getSubcontractor(id) {
        const [subcontractor] = await db.select().from(subcontractors).where(eq(subcontractors.id, id));
        return subcontractor || undefined;
    }
    async createSubcontractor(subcontractorData) {
        const [subcontractor] = await db
            .insert(subcontractors)
            .values(subcontractorData)
            .returning();
        return subcontractor;
    }
    async updateSubcontractor(id, subcontractorData) {
        const [subcontractor] = await db
            .update(subcontractors)
            .set({ ...subcontractorData, updatedAt: new Date() })
            .where(eq(subcontractors.id, id))
            .returning();
        return subcontractor || undefined;
    }
    async deleteSubcontractor(id) {
        const result = await db.delete(subcontractors).where(eq(subcontractors.id, id)).returning();
        return result.length > 0;
    }
    // Subcontractor Certification operations
    async getSubcontractorCertifications(subcontractorId) {
        return await db
            .select()
            .from(subcontractorCertifications)
            .where(eq(subcontractorCertifications.subcontractorId, subcontractorId))
            .orderBy(subcontractorCertifications.expiryDate);
    }
    async createSubcontractorCertification(certificationData) {
        const [certification] = await db
            .insert(subcontractorCertifications)
            .values(certificationData)
            .returning();
        return certification;
    }
    async updateSubcontractorCertification(id, certificationData) {
        const [certification] = await db
            .update(subcontractorCertifications)
            .set({ ...certificationData, updatedAt: new Date() })
            .where(eq(subcontractorCertifications.id, id))
            .returning();
        return certification || undefined;
    }
    async deleteSubcontractorCertification(id) {
        const result = await db.delete(subcontractorCertifications).where(eq(subcontractorCertifications.id, id)).returning();
        return result.length > 0;
    }
    async getSubcontractorComplianceStatus(id) {
        const subcontractor = await this.getSubcontractor(id);
        if (!subcontractor) {
            return { compliant: false, issues: ['Subcontractor not found'] };
        }
        const today = new Date();
        const issues = [];
        if (new Date(subcontractor.publicLiabilityExpiryDate) < today) {
            issues.push(`Public Liability Insurance expired on ${new Date(subcontractor.publicLiabilityExpiryDate).toLocaleDateString('en-GB')}`);
        }
        if (new Date(subcontractor.employerLiabilityExpiryDate) < today) {
            issues.push(`Employer Liability Insurance expired on ${new Date(subcontractor.employerLiabilityExpiryDate).toLocaleDateString('en-GB')}`);
        }
        const certifications = await this.getSubcontractorCertifications(id);
        for (const cert of certifications) {
            if (cert.expiryDate && new Date(cert.expiryDate) < today) {
                issues.push(`Certification "${cert.certificationName}" expired on ${new Date(cert.expiryDate).toLocaleDateString('en-GB')}`);
            }
        }
        return { compliant: issues.length === 0, issues };
    }
    // Enhanced email queue operations
    async getEmailQueueItems(options = {}) {
        const { limit = 100, status, emailType } = options;
        const conditions = [];
        if (status) {
            conditions.push(eq(emailQueue.status, status));
        }
        if (emailType) {
            conditions.push(eq(emailQueue.emailType, emailType));
        }
        if (conditions.length > 0) {
            return await db.select().from(emailQueue)
                .where(and(...conditions))
                .orderBy(desc(emailQueue.createdAt))
                .limit(limit);
        }
        else {
            return await db.select().from(emailQueue)
                .orderBy(desc(emailQueue.createdAt))
                .limit(limit);
        }
    }
    // Get email logs by type
    async getEmailLogsByType(emailType, limit = 100) {
        return await db.select().from(emailLogs)
            .where(eq(emailLogs.emailType, emailType))
            .orderBy(desc(emailLogs.sentAt))
            .limit(limit);
    }
    // Get email logs by entity
    async getEmailLogsByEntity(emailType, entityId) {
        return await db.select().from(emailLogs)
            .where(and(eq(emailLogs.emailType, emailType), eq(emailLogs.entityId, entityId)))
            .orderBy(desc(emailLogs.sentAt));
    }
    // Delete email queue item
    async deleteEmailQueueItem(id) {
        try {
            // First, update any email logs that reference this queue item to set queueId to null
            await db.update(emailLogs)
                .set({ queueId: null })
                .where(eq(emailLogs.queueId, id));
            // Now delete the queue item
            const result = await db.delete(emailQueue).where(eq(emailQueue.id, id));
            return (result.rowCount ?? 0) > 0;
        }
        catch (error) {
            console.error("Error deleting email queue item:", error);
            return false;
        }
    }
    // Project preferred suppliers operations
    async getProjectPreferredSuppliers(projectId) {
        return await db.select().from(projectPreferredSuppliers)
            .where(eq(projectPreferredSuppliers.projectId, projectId))
            .orderBy(desc(projectPreferredSuppliers.createdAt));
    }
    async addProjectPreferredSupplier(data) {
        const [result] = await db.insert(projectPreferredSuppliers).values(data).returning();
        return result;
    }
    async updateProjectPreferredSupplier(id, data) {
        const [result] = await db
            .update(projectPreferredSuppliers)
            .set({ ...data, updatedAt: new Date() })
            .where(eq(projectPreferredSuppliers.id, id))
            .returning();
        return result;
    }
    async removeProjectPreferredSupplier(id) {
        try {
            await db.delete(projectPreferredSuppliers).where(eq(projectPreferredSuppliers.id, id));
            return true;
        }
        catch (error) {
            console.error("Error deleting project preferred supplier:", error);
            return false;
        }
    }
    async getProjectPreferredSuppliersWithDetails(projectId) {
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
            .where(eq(projectPreferredSuppliers.projectId, projectId))
            .orderBy(desc(projectPreferredSuppliers.createdAt));
    }
    // Supplier Audit Trail operations
    async createSupplierAuditTrail(data) {
        const [auditEntry] = await db.insert(supplierAuditTrail).values(data).returning();
        return auditEntry;
    }
    async getSupplierAuditTrail(supplierId, limit = 100) {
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
                name: sql `CONCAT(${users.firstName}, ' ', ${users.lastName})`,
                email: users.email
            },
            supplier: {
                name: suppliers.name
            }
        })
            .from(supplierAuditTrail)
            .innerJoin(users, eq(users.id, supplierAuditTrail.userId))
            .innerJoin(suppliers, eq(suppliers.id, supplierAuditTrail.supplierId))
            .orderBy(desc(supplierAuditTrail.timestamp))
            .limit(limit);
        if (supplierId) {
            return await query.where(eq(supplierAuditTrail.supplierId, supplierId));
        }
        return await query;
    }
    // Error Log operations
    async getErrorLogs(limit = 100) {
        try {
            return await db
                .select()
                .from(errorLogs)
                .orderBy(desc(errorLogs.timestamp))
                .limit(limit);
        }
        catch (error) {
            console.error("Error fetching error logs:", error);
            return [];
        }
    }
    async createErrorLog(errorLog) {
        const [newErrorLog] = await db
            .insert(errorLogs)
            .values(errorLog)
            .returning();
        return newErrorLog;
    }
    async deleteErrorLog(id) {
        try {
            const result = await db.delete(errorLogs).where(eq(errorLogs.id, id));
            return (result.rowCount ?? 0) > 0;
        }
        catch (error) {
            console.error("Error deleting error log:", error);
            return false;
        }
    }
    async clearErrorLogs() {
        try {
            await db.delete(errorLogs);
        }
        catch (error) {
            console.error("Error clearing error logs:", error);
            throw error;
        }
    }
    // Email Tracking operations
    async createEmailTracking(trackingData) {
        try {
            const [tracking] = await db.insert(emailTracking).values(trackingData).returning();
            return tracking;
        }
        catch (error) {
            console.error("Error creating email tracking:", error);
            throw error;
        }
    }
    async getEmailTrackingByToken(trackingToken) {
        try {
            const [tracking] = await db
                .select()
                .from(emailTracking)
                .where(eq(emailTracking.trackingToken, trackingToken))
                .limit(1);
            return tracking;
        }
        catch (error) {
            console.error("Error fetching email tracking by token:", error);
            throw error;
        }
    }
    async getEmailTrackingEvents(emailLogId, limit = 100) {
        try {
            const baseQuery = db
                .select()
                .from(emailTracking)
                .orderBy(desc(emailTracking.timestamp))
                .limit(limit);
            const result = emailLogId
                ? await baseQuery.where(eq(emailTracking.emailLogId, emailLogId))
                : await baseQuery;
            return result;
        }
        catch (error) {
            console.error("Error fetching email tracking events:", error);
            throw error;
        }
    }
    async getTrackingStats(entityType, entityId) {
        try {
            // Build base query for emails
            const emailWhereClause = (entityType && entityId)
                ? and(eq(emailLogs.emailType, entityType), eq(emailLogs.entityId, entityId))
                : undefined;
            const [emailCount] = emailWhereClause
                ? await db.select({ count: count() }).from(emailLogs).where(emailWhereClause)
                : await db.select({ count: count() }).from(emailLogs);
            const totalEmails = emailCount.count;
            // Build query for tracking events
            const trackingWhereClause = (entityType && entityId)
                ? and(eq(emailTracking.entityType, entityType), eq(emailTracking.entityId, entityId))
                : undefined;
            const trackingCounts = trackingWhereClause
                ? await db.select({ eventType: emailTracking.eventType, count: count() }).from(emailTracking).where(trackingWhereClause).groupBy(emailTracking.eventType)
                : await db.select({ eventType: emailTracking.eventType, count: count() }).from(emailTracking).groupBy(emailTracking.eventType);
            const totalOpens = trackingCounts.find(t => t.eventType === 'opened')?.count || 0;
            const totalDownloads = trackingCounts.find(t => t.eventType === 'pdf_downloaded')?.count || 0;
            return {
                totalEmails,
                totalOpens,
                totalDownloads,
                openRate: totalEmails > 0 ? (totalOpens / totalEmails) * 100 : 0,
                downloadRate: totalEmails > 0 ? (totalDownloads / totalEmails) * 100 : 0
            };
        }
        catch (error) {
            console.error("Error fetching tracking stats:", error);
            throw error;
        }
    }
    async createTrackingToken(emailLogId, entityType, entityId, recipientEmail) {
        try {
            const trackingToken = crypto.randomUUID();
            // Create a placeholder tracking record to link the token to the email log
            await db.insert(emailTracking).values({
                emailLogId,
                trackingToken,
                eventType: 'opened', // This will be the event type when an actual tracking event occurs
                entityType,
                entityId,
                recipientEmail
            });
            return trackingToken;
        }
        catch (error) {
            console.error("Error creating tracking token:", error);
            throw error;
        }
    }
    async getJobRoles() {
        try {
            return await db.select().from(jobRoles).orderBy(jobRoles.name);
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getJobRoles', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    async createJobRole(jobRoleData) {
        try {
            const [jobRole] = await db.insert(jobRoles).values(jobRoleData).returning();
            return jobRole;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('createJobRole', error instanceof Error ? error : new Error(String(error)), undefined, undefined, jobRoleData);
            throw error;
        }
    }
    async getEmployees() {
        try {
            const result = await db
                .select({
                id: employees.id,
                employeeNumber: sql `'EMP-' || LPAD(${employees.id}::text, 4, '0')`,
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
                .orderBy(employees.lastName, employees.firstName);
            return result;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getEmployees', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    async getEmployee(id) {
        try {
            const [employee] = await db
                .select({
                id: employees.id,
                employeeNumber: sql `'EMP-' || LPAD(${employees.id}::text, 4, '0')`,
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
                .where(eq(employees.id, id));
            return employee;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getEmployee', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
            throw error;
        }
    }
    async createEmployee(employeeData) {
        try {
            const [employee] = await db.insert(employees).values(employeeData).returning();
            return employee;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('createEmployee', error instanceof Error ? error : new Error(String(error)), undefined, undefined, employeeData);
            throw error;
        }
    }
    async updateEmployee(id, employeeData) {
        try {
            const [employee] = await db
                .update(employees)
                .set({ ...employeeData, updatedAt: new Date() })
                .where(eq(employees.id, id))
                .returning();
            return employee;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('updateEmployee', error instanceof Error ? error : new Error(String(error)), undefined, String(id), employeeData);
            throw error;
        }
    }
    async deleteEmployee(id) {
        try {
            await db.delete(employeeCertifications).where(eq(employeeCertifications.employeeId, id));
            await db.delete(employees).where(eq(employees.id, id));
            return true;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('deleteEmployee', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
            throw error;
        }
    }
    async getCertificationTypes() {
        try {
            return await db.select().from(certificationTypes).orderBy(certificationTypes.sortOrder, certificationTypes.name);
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getCertificationTypes', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    async getCertificationType(id) {
        try {
            const [certType] = await db.select().from(certificationTypes).where(eq(certificationTypes.id, id));
            return certType;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getCertificationType', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
            throw error;
        }
    }
    async findCertificationTypeByHierarchy(scheme, category, variant) {
        try {
            const conditions = [
                eq(certificationTypes.scheme, scheme),
                eq(certificationTypes.category, category)
            ];
            if (variant) {
                conditions.push(eq(certificationTypes.variant, variant));
            }
            else {
                conditions.push(sql `${certificationTypes.variant} IS NULL`);
            }
            const [certType] = await db
                .select()
                .from(certificationTypes)
                .where(and(...conditions));
            return certType;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('findCertificationTypeByHierarchy', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { scheme, category, variant });
            throw error;
        }
    }
    async createCertificationType(certTypeData) {
        try {
            const [certType] = await db.insert(certificationTypes).values(certTypeData).returning();
            return certType;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('createCertificationType', error instanceof Error ? error : new Error(String(error)), undefined, undefined, certTypeData);
            throw error;
        }
    }
    async updateCertificationType(id, certTypeData) {
        try {
            const [certType] = await db
                .update(certificationTypes)
                .set({ ...certTypeData, updatedAt: new Date() })
                .where(eq(certificationTypes.id, id))
                .returning();
            return certType;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('updateCertificationType', error instanceof Error ? error : new Error(String(error)), undefined, String(id), certTypeData);
            throw error;
        }
    }
    async deleteCertificationType(id) {
        try {
            // First delete all employee certifications with this type (cascade delete)
            await db.delete(employeeCertifications).where(eq(employeeCertifications.certificationTypeId, id));
            // Then delete the certification type itself
            await db.delete(certificationTypes).where(eq(certificationTypes.id, id));
            return true;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('deleteCertificationType', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
            throw error;
        }
    }
    async getCertificationsByType(certificationTypeId) {
        try {
            const results = await db
                .select()
                .from(employeeCertifications)
                .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
                .where(eq(employeeCertifications.certificationTypeId, certificationTypeId));
            return results.map(row => ({
                ...row.employee_certifications,
                employee: row.employees
            }));
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getCertificationsByType', error instanceof Error ? error : new Error(String(error)), undefined, String(certificationTypeId));
            throw error;
        }
    }
    async getEmployeeCertifications(employeeId) {
        try {
            return await db.select().from(employeeCertifications).where(eq(employeeCertifications.employeeId, employeeId));
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getEmployeeCertifications', error instanceof Error ? error : new Error(String(error)), undefined, String(employeeId));
            throw error;
        }
    }
    async getAllEmployeeCertifications() {
        try {
            const results = await db
                .select()
                .from(employeeCertifications)
                .leftJoin(employees, eq(employeeCertifications.employeeId, employees.id))
                .leftJoin(certificationTypes, eq(employeeCertifications.certificationTypeId, certificationTypes.id));
            return results.map(row => ({
                ...row.employee_certifications,
                employee: row.employees,
                certificationType: row.certification_types
            }));
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getAllEmployeeCertifications', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    // Calendar-specific: only certifications for active employees (SQL-level filter)
    async getActiveEmployeeCertificationsForCalendar() {
        try {
            const results = await db
                .select()
                .from(employeeCertifications)
                .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
                .leftJoin(certificationTypes, eq(employeeCertifications.certificationTypeId, certificationTypes.id))
                .where(and(eq(employees.status, 'active'), sql `${employeeCertifications.expiryDate} = (
              SELECT MAX(ec2.expiry_date)
              FROM employee_certifications ec2
              WHERE ec2.employee_id = ${employeeCertifications.employeeId}
                AND ec2.certification_type_id = ${employeeCertifications.certificationTypeId}
            )`));
            return results.map(row => ({
                ...row.employee_certifications,
                employee: row.employees,
                certificationType: row.certification_types
            }));
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getActiveEmployeeCertificationsForCalendar', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    async createEmployeeCertification(certificationData) {
        try {
            // Check for existing cert with same employeeId + certificationTypeId — order newest first so we update the most-recent record
            const existing = await db
                .select({ id: employeeCertifications.id })
                .from(employeeCertifications)
                .where(and(eq(employeeCertifications.employeeId, certificationData.employeeId), eq(employeeCertifications.certificationTypeId, certificationData.certificationTypeId)))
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
            }
            else {
                const [created] = await db.insert(employeeCertifications).values(certificationData).returning();
                return created;
            }
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('createEmployeeCertification', error instanceof Error ? error : new Error(String(error)), undefined, undefined, certificationData);
            throw error;
        }
    }
    async updateEmployeeCertification(id, certificationData) {
        try {
            const [certification] = await db
                .update(employeeCertifications)
                .set({ ...certificationData, updatedAt: new Date() })
                .where(eq(employeeCertifications.id, id))
                .returning();
            return certification;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('updateEmployeeCertification', error instanceof Error ? error : new Error(String(error)), undefined, String(id), certificationData);
            throw error;
        }
    }
    async deleteEmployeeCertification(id) {
        try {
            await db.delete(employeeCertifications).where(eq(employeeCertifications.id, id));
            return true;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('deleteEmployeeCertification', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
            throw error;
        }
    }
    // Emergency PO operations
    async getEmergencyPos() {
        try {
            return await db.select().from(emergencyPos).orderBy(desc(emergencyPos.createdAt));
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getEmergencyPos', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    async getEmergencyPo(id) {
        try {
            const [epo] = await db.select().from(emergencyPos).where(eq(emergencyPos.id, id));
            return epo;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getEmergencyPo', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
            throw error;
        }
    }
    async getEmergencyPoByNumber(epoNumber) {
        try {
            const [epo] = await db.select().from(emergencyPos).where(eq(emergencyPos.epoNumber, epoNumber));
            return epo;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getEmergencyPoByNumber', error instanceof Error ? error : new Error(String(error)), undefined, epoNumber);
            throw error;
        }
    }
    async createEmergencyPo(epoData) {
        try {
            const epoNumber = await this.generateEmergencyPoNumber();
            const [epo] = await db.insert(emergencyPos).values({ ...epoData, epoNumber }).returning();
            return epo;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('createEmergencyPo', error instanceof Error ? error : new Error(String(error)), undefined, undefined, epoData);
            throw error;
        }
    }
    async updateEmergencyPo(id, epoData) {
        try {
            const [epo] = await db
                .update(emergencyPos)
                .set({ ...epoData, updatedAt: new Date() })
                .where(eq(emergencyPos.id, id))
                .returning();
            return epo;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('updateEmergencyPo', error instanceof Error ? error : new Error(String(error)), undefined, String(id), epoData);
            throw error;
        }
    }
    async getUserEmergencyPoCountThisWeek(userId) {
        try {
            // Get start of current week (Monday)
            const now = new Date();
            const dayOfWeek = now.getDay();
            const diff = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Adjust for Monday start
            const weekStart = new Date(now);
            weekStart.setDate(now.getDate() - diff);
            weekStart.setHours(0, 0, 0, 0);
            const result = await db
                .select({ count: count() })
                .from(emergencyPos)
                .where(and(eq(emergencyPos.createdById, userId), gte(emergencyPos.createdAt, weekStart)));
            return result[0]?.count || 0;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getUserEmergencyPoCountThisWeek', error instanceof Error ? error : new Error(String(error)), userId);
            throw error;
        }
    }
    async getAllUsersEmergencyPoCountsThisWeek() {
        try {
            const now = new Date();
            const dayOfWeek = now.getDay();
            const diff = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const weekStart = new Date(now);
            weekStart.setDate(now.getDate() - diff);
            weekStart.setHours(0, 0, 0, 0);
            const result = await db
                .select({
                userId: emergencyPos.createdById,
                count: count()
            })
                .from(emergencyPos)
                .where(gte(emergencyPos.createdAt, weekStart))
                .groupBy(emergencyPos.createdById);
            return result.map(r => ({ userId: r.userId ?? '', count: r.count }));
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getAllUsersEmergencyPoCountsThisWeek', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    async generateEmergencyPoNumber() {
        try {
            // Format: CCE-EPO-DDMMYY-XXX
            const today = new Date();
            const dateStr = format(today, 'ddMMyy');
            const prefix = `CCE-EPO-${dateStr}`;
            // Get the highest sequence number for today
            const todayStart = new Date(today);
            todayStart.setHours(0, 0, 0, 0);
            const todayEnd = new Date(today);
            todayEnd.setHours(23, 59, 59, 999);
            const existingPos = await db
                .select({ epoNumber: emergencyPos.epoNumber })
                .from(emergencyPos)
                .where(and(gte(emergencyPos.createdAt, todayStart), lte(emergencyPos.createdAt, todayEnd)));
            let nextSequence = 1;
            if (existingPos.length > 0) {
                // Extract sequence numbers and find max
                const sequences = existingPos
                    .map(po => {
                    const parts = po.epoNumber.split('-');
                    return parseInt(parts[3] || '0', 10);
                })
                    .filter(n => !isNaN(n));
                if (sequences.length > 0) {
                    nextSequence = Math.max(...sequences) + 1;
                }
            }
            // Format sequence as 3-digit string (001, 002, etc.)
            const sequenceStr = String(nextSequence).padStart(3, '0');
            return `${prefix}-${sequenceStr}`;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('generateEmergencyPoNumber', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    async getEmergencyPosAwaitingReconciliation() {
        try {
            return await db
                .select()
                .from(emergencyPos)
                .where(eq(emergencyPos.reconciledInQuickbooks, false))
                .orderBy(desc(emergencyPos.createdAt));
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getEmergencyPosAwaitingReconciliation', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    // Vehicle operations for Fleet Management
    async getVehicles() {
        try {
            return await db.select().from(vehicles).orderBy(vehicles.registration);
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getVehicles', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    async getVehicle(id) {
        try {
            const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, id));
            return vehicle;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id });
            throw error;
        }
    }
    async createVehicle(vehicle) {
        try {
            const [newVehicle] = await db.insert(vehicles).values(vehicle).returning();
            return newVehicle;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('createVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { vehicle });
            throw error;
        }
    }
    async updateVehicle(id, vehicle) {
        try {
            const [updatedVehicle] = await db
                .update(vehicles)
                .set({ ...vehicle, updatedAt: new Date() })
                .where(eq(vehicles.id, id))
                .returning();
            return updatedVehicle;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('updateVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id, vehicle });
            throw error;
        }
    }
    async deleteVehicle(id) {
        try {
            await db.delete(vehicles).where(eq(vehicles.id, id));
            return true;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('deleteVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id });
            return false;
        }
    }
    // System Log operations for activity tracking
    async getSystemLogs(options) {
        try {
            const limit = options?.limit || 50;
            const offset = options?.offset || 0;
            const conditions = [];
            if (options?.userId) {
                conditions.push(eq(systemLogs.userId, options.userId));
            }
            if (options?.action) {
                conditions.push(eq(systemLogs.action, options.action));
            }
            if (options?.entityType) {
                conditions.push(eq(systemLogs.entityType, options.entityType));
            }
            if (options?.startDate) {
                conditions.push(gte(systemLogs.timestamp, options.startDate));
            }
            if (options?.endDate) {
                conditions.push(lte(systemLogs.timestamp, options.endDate));
            }
            const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
            const [logs, countResult] = await Promise.all([
                db.select()
                    .from(systemLogs)
                    .where(whereClause)
                    .orderBy(desc(systemLogs.timestamp))
                    .limit(limit)
                    .offset(offset),
                db.select({ count: count() })
                    .from(systemLogs)
                    .where(whereClause)
            ]);
            return {
                logs,
                total: countResult[0]?.count || 0
            };
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('getSystemLogs', error instanceof Error ? error : new Error(String(error)));
            throw error;
        }
    }
    async createSystemLog(log) {
        try {
            const [newLog] = await db.insert(systemLogs).values(log).returning();
            return newLog;
        }
        catch (error) {
            await ErrorLogger.logDatabaseError('createSystemLog', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { log });
            throw error;
        }
    }
    // Compliance - Insurance Documents
    async getInsuranceDocuments() {
        return db.select().from(insuranceDocuments).orderBy(insuranceDocuments.expiryDate);
    }
    async getInsuranceDocumentById(id) {
        const [doc] = await db.select().from(insuranceDocuments).where(eq(insuranceDocuments.id, id));
        return doc;
    }
    async createInsuranceDocument(doc) {
        const [created] = await db.insert(insuranceDocuments).values(doc).returning();
        return created;
    }
    async updateInsuranceDocument(id, doc) {
        const [updated] = await db.update(insuranceDocuments)
            .set({ ...doc, updatedAt: new Date() })
            .where(eq(insuranceDocuments.id, id))
            .returning();
        return updated;
    }
    async deleteInsuranceDocument(id) {
        await db.delete(insuranceDocuments).where(eq(insuranceDocuments.id, id));
    }
    async getExpiringDocuments(daysAhead) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const future = new Date(today);
        future.setDate(future.getDate() + daysAhead);
        return db.select().from(insuranceDocuments)
            .where(lte(insuranceDocuments.expiryDate, future.toISOString().split('T')[0]))
            .orderBy(insuranceDocuments.expiryDate);
    }
    async getAllUserEmails() {
        const result = await db.select({ email: users.email }).from(users).where(eq(users.isActive, true));
        return result.map(r => r.email).filter(Boolean);
    }
    async getUsersByRole(role) {
        return db.select().from(users).where(and(eq(users.role, role), eq(users.isActive, true)));
    }
}
export const storage = new DatabaseStorage();
