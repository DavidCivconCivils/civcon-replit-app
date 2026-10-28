import { 
  users, 
  projects, 
  projectDeliveryAddresses,
  suppliers, 
  supplierDepots,
  requisitions, 
  requisitionItems, 
  purchaseOrders,
  purchaseOrderAuditTrail,
  supplierItems,
  emailLogs,
  appSettings,
  emailQueue,
  emailTracking,
  notifications,
  subcontractors,
  subcontractorCertifications,
  projectPreferredSuppliers,
  sessions,
  errorLogs,
  supplierAuditTrail,
  jobRoles,
  employees,
  certificationTypes,
  employeeCertifications,
  emergencyPos,
  vehicles,
  systemLogs,
  insuranceDocuments,
  quickbooksTokens,
  userCompanies,
  type User,
  type Project, 
  type ProjectDeliveryAddress,
  type Supplier, 
  type SupplierDepot,
  type Requisition, 
  type RequisitionItem, 
  type PurchaseOrder,
  type SupplierItem,
  type EmailLog,
  type EmailTracking,
  type Notification,
  type Subcontractor,
  type SubcontractorCertification,
  type ProjectPreferredSuppliers,
  type ErrorLog,
  type SupplierAuditTrail,
  type PurchaseOrderAuditTrail,
  type JobRole,
  type Employee,
  type EmployeeWithDetails,
  type CertificationType,
  type EmployeeCertification,
  type EmergencyPo,
  type Vehicle,
  type SystemLog,
  type InsuranceDocument,
  type InsertInsuranceDocument
} from "@shared/schema";
import type {
  UpsertUser, 
  InsertProject,
  InsertProjectDeliveryAddress,
  InsertSupplier,
  InsertSupplierDepot,
  InsertRequisition,
  InsertRequisitionItem,
  InsertPurchaseOrder,
  InsertSupplierItem,
  InsertEmailLog,
  InsertEmailTracking,
  InsertNotification,
  InsertSubcontractor,
  InsertSubcontractorCertification,
  InsertProjectPreferredSuppliers,
  InsertErrorLog,
  InsertSupplierAuditTrail,
  InsertPurchaseOrderAuditTrail,
  InsertJobRole,
  InsertEmployee,
  InsertCertificationType,
  InsertEmployeeCertification,
  InsertEmergencyPo,
  InsertVehicle,
  InsertSystemLog
} from "@shared/schema";
import { txDb as db, inTransaction, advisoryLock } from "./dbTransaction";
import { eq, and, or, desc, sql, count, sum, gte, lte, inArray, ilike, ne } from "drizzle-orm";
import { format } from "date-fns";
import * as crypto from "crypto";
import ErrorLogger from "./errorLogger";
import { currentCompanyId as cid, maybeCompanyId, withoutCompany } from "./companyContext";
import { getCompany } from "./companies";

// Ids of the active company's parent records. Child tables (depots, items, addresses,
// certifications…) carry no company_id of their own, so they are scoped through these.
const companyProjectIds = () => db.select({ id: projects.id }).from(projects).where(eq(projects.companyId, cid()));
const companySupplierIds = () => db.select({ id: suppliers.id }).from(suppliers).where(eq(suppliers.companyId, cid()));
const companyRequisitionIds = () => db.select({ id: requisitions.id }).from(requisitions).where(eq(requisitions.companyId, cid()));
const companySubcontractorIds = () => db.select({ id: subcontractors.id }).from(subcontractors).where(eq(subcontractors.companyId, cid()));
const companyEmployeeIds = () => db.select({ id: employees.id }).from(employees).where(eq(employees.companyId, cid()));
const companyEmailLogIds = () => db.select({ id: emailLogs.id }).from(emailLogs).where(eq(emailLogs.companyId, cid()));
const companyUserIds = () => db.select({ id: userCompanies.userId }).from(userCompanies).where(eq(userCompanies.companyId, cid()));

export class NotInCompanyError extends Error {
  constructor(entity: string, id: number) {
    super(`${entity} with ID ${id} does not exist`);
    this.name = "NotInCompanyError";
  }
}

// A date or timestamp as its UK calendar date, YYYY-MM-DD (sorts as a string).
function ukDate(value: Date | string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}

// Spend figures count only POs actually issued to suppliers.
const issuedPo = () => eq(purchaseOrders.status, 'issued');

// Error logs an admin of the active company may see: their company's, plus ones
// raised outside any company (e.g. before sign-in).
const companyErrorLogs = () => or(eq(errorLogs.companyId, cid()), sql`${errorLogs.companyId} IS NULL`);

// ILIKE pattern matching `text` literally anywhere (escapes % _ and \).
function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
}

// Monday 00:00 of the current week in UK time, for weekly limits.
const ukWeekStart = sql`(date_trunc('week', now() AT TIME ZONE 'Europe/London') AT TIME ZONE 'Europe/London')`;

// A record can't be deleted because other records still refer to it.
export class InUseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InUseError";
  }
}

export class EmergencyLimitError extends Error {
  constructor(public limit: number) {
    super(`Weekly emergency PO limit of ${limit} reached`);
    this.name = "EmergencyLimitError";
  }
}

// Prefix for REQ/PO numbers of the active company ("" for the original company).
async function numberPrefix(): Promise<string> {
  const company = await getCompany(cid());
  return company?.numberPrefix ?? "";
}

// Interface for storage operations
export interface IStorage {
  // User operations
  getUser(id: string): Promise<User | undefined>;
  getUsers(): Promise<User[]>;
  getCompanyUsers(): Promise<User[]>;
  upsertUser(user: UpsertUser): Promise<User>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: UpsertUser): Promise<User>;
  updateUser(id: string, userData: Partial<UpsertUser>): Promise<User | undefined>;
  deleteUser(id: string): Promise<'deleted' | 'deactivated' | false>;
  getActiveSessions(): Promise<string[]>; // Returns array of user IDs with active sessions
  getOnlineUsers(): Promise<{ id: string; name: string }[]>;
  deleteUserSessions(userId: string): Promise<number>; // Deletes all sessions for a user, returns count deleted

  // Project operations
  getProjects(): Promise<Project[]>;
  getProject(id: number): Promise<Project | undefined>;
  createProject(project: InsertProject): Promise<Project>;
  updateProject(id: number, project: Partial<InsertProject>): Promise<Project | undefined>;
  deleteProject(id: number): Promise<boolean>;

  // Project Delivery Address operations
  getProjectDeliveryAddresses(projectId: number): Promise<ProjectDeliveryAddress[]>;
  getProjectDeliveryAddress(id: number): Promise<ProjectDeliveryAddress | undefined>;
  createProjectDeliveryAddress(address: InsertProjectDeliveryAddress): Promise<ProjectDeliveryAddress>;
  updateProjectDeliveryAddress(id: number, address: Partial<InsertProjectDeliveryAddress>): Promise<ProjectDeliveryAddress | undefined>;
  deleteProjectDeliveryAddress(id: number): Promise<boolean>;

  // Supplier operations
  getSuppliers(): Promise<Supplier[]>;
  searchSuppliers(searchTerm: string): Promise<Supplier[]>;
  getSupplier(id: number): Promise<Supplier | undefined>;
  createSupplier(supplier: InsertSupplier): Promise<Supplier>;
  updateSupplier(id: number, supplier: Partial<InsertSupplier>): Promise<Supplier | undefined>;
  deleteSupplier(id: number, confirmed?: boolean): Promise<{success: boolean, requiresConfirmation?: boolean, message?: string}>;

  // Supplier merge operations
  getMergePreview(supplierId: number): Promise<{
    requisitions: number;
    purchaseOrders: number;
    items: number;
    depots: number;
  }>;
  mergeSuppliers(keepSupplierId: number, transferSupplierId: number): Promise<void>;

  // Supplier Depot operations
  getSupplierDepots(supplierId: number): Promise<SupplierDepot[]>;
  getSupplierDepot(id: number): Promise<SupplierDepot | undefined>;
  createSupplierDepot(depot: InsertSupplierDepot): Promise<SupplierDepot>;
  updateSupplierDepot(id: number, depot: Partial<InsertSupplierDepot>): Promise<SupplierDepot | undefined>;
  deleteSupplierDepot(id: number): Promise<boolean>;

  // Supplier Items operations
  getSupplierItems(supplierId: number): Promise<SupplierItem[]>;
  getSupplierItem(id: number): Promise<SupplierItem | undefined>;
  getAllSupplierItemsWithSupplier(): Promise<(SupplierItem & { supplier: Supplier })[]>;
  getCatalogItemsPaginated(options: {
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
  }>;
  createSupplierItem(item: InsertSupplierItem): Promise<SupplierItem>;
  updateSupplierItem(id: number, item: Partial<InsertSupplierItem>): Promise<SupplierItem | undefined>;
  deleteSupplierItem(id: number): Promise<boolean>;

  // Requisition operations
  getRequisitions(): Promise<Requisition[]>;
  getRequisitionsPaginated(options: {
    page?: number;
    pageSize?: number;
    status?: string;
    projectId?: number;
    search?: string;
    userId?: string; // For filtering by requester
  }): Promise<{
    requisitions: Requisition[];
    totalCount: number;
    statusCounts: {
      pending: number;
      contracts_approved: number;
      financial_controller_approved: number;
      approved: number;
      rejected: number;
      cancelled: number;
      all: number;
    };
  }>;
  getRequisition(id: number): Promise<Requisition | undefined>;
  getRequisitionByNumber(number: string): Promise<Requisition | undefined>;
  getRequisitionsByUser(userId: string): Promise<Requisition[]>;
  createRequisition(requisition: InsertRequisition, items: InsertRequisitionItem[]): Promise<Requisition>;
  updateRequisition(id: number, requisition: Partial<InsertRequisition>): Promise<Requisition | undefined>;
  transitionRequisitionStatus(id: number, expectedStatuses: string[], data: Partial<InsertRequisition>): Promise<Requisition | undefined>;
  replaceRequisitionItems(requisitionId: number, items: InsertRequisitionItem[]): Promise<void>;
  getRequisitionItems(requisitionId: number): Promise<RequisitionItem[]>;
  createRequisitionItems(requisitionId: number, items: InsertRequisitionItem[]): Promise<void>;
  deleteRequisitionItems(requisitionId: number): Promise<void>;

  // Purchase Order operations
  getPurchaseOrders(): Promise<PurchaseOrder[]>;
  getPurchaseOrder(id: number): Promise<PurchaseOrder | undefined>;
  getPurchaseOrderByNumber(poNumber: string): Promise<PurchaseOrder | undefined>;
  createPurchaseOrder(purchaseOrder: InsertPurchaseOrder): Promise<PurchaseOrder>;
  updatePurchaseOrder(id: number, purchaseOrder: Partial<InsertPurchaseOrder>): Promise<PurchaseOrder | undefined>;
  transitionPurchaseOrderStatus(id: number, expectedStatus: string, data: Partial<InsertPurchaseOrder>): Promise<PurchaseOrder | undefined>;
  getPurchaseOrderByRequisition(requisitionId: number): Promise<PurchaseOrder | undefined>;
  
  // Purchase Order Audit Trail operations
  createPurchaseOrderAuditTrail(auditTrail: InsertPurchaseOrderAuditTrail): Promise<PurchaseOrderAuditTrail>;
  getPurchaseOrderAuditTrail(poNumber?: string): Promise<PurchaseOrderAuditTrail[]>;

  // Report operations
  getProjectExpenditures(): Promise<{ projectId: number, projectName: string, totalAmount: string }[]>;
  getRequisitionsByStatus(): Promise<{ status: string, count: number }[]>;
  getTopSuppliers(limit: number): Promise<{ supplierId: number, supplierName: string, orderCount: number, totalAmount: string }[]>;
  getTopProjectsBySpend(limit: number): Promise<{ projectId: number, projectName: string, totalSpend: number }[]>;
  getMonthlyPurchaseTrend(): Promise<{ month: string, totalAmount: string, orderCount: number }[]>;
  getUserExpenditures(): Promise<{ userId: string, userName: string, totalAmount: string, requisitionCount: number }[]>;

  // Notification operations
  getNotifications(userId: string, limit?: number): Promise<Notification[]>;
  getUnreadNotificationCount(userId: string): Promise<number>;
  createNotification(notification: InsertNotification): Promise<Notification>;
  markNotificationAsRead(notificationId: number, userId: string): Promise<boolean>;
  markAllNotificationsAsRead(userId: string): Promise<boolean>;
  deleteNotification(notificationId: number, userId: string): Promise<boolean>;

  // Subcontractor operations
  getSubcontractors(): Promise<Subcontractor[]>;
  getSubcontractor(id: number): Promise<Subcontractor | undefined>;
  createSubcontractor(subcontractor: InsertSubcontractor): Promise<Subcontractor>;
  updateSubcontractor(id: number, subcontractor: Partial<InsertSubcontractor>): Promise<Subcontractor | undefined>;
  deleteSubcontractor(id: number): Promise<boolean>;

  // Project preferred suppliers operations
  getProjectPreferredSuppliers(projectId: number): Promise<ProjectPreferredSuppliers[]>;
  addProjectPreferredSupplier(data: InsertProjectPreferredSuppliers): Promise<ProjectPreferredSuppliers>;
  updateProjectPreferredSupplier(id: number, data: Partial<InsertProjectPreferredSuppliers>): Promise<ProjectPreferredSuppliers | undefined>;
  removeProjectPreferredSupplier(id: number): Promise<boolean>;
  syncProjectPreferredSuppliers(projectId: number): Promise<void>;
  linkSupplierToAllProjects(supplierId: number): Promise<void>;
  findSupplierByEmail(email: string, excludeId?: number): Promise<Supplier | undefined>;
  getProjectPreferredSuppliersWithDetails(projectId: number): Promise<(ProjectPreferredSuppliers & { supplier: Supplier })[]>;

  // Subcontractor Certification operations
  getSubcontractorCertifications(subcontractorId: number): Promise<SubcontractorCertification[]>;
  createSubcontractorCertification(certification: InsertSubcontractorCertification): Promise<SubcontractorCertification>;
  updateSubcontractorCertification(id: number, certification: Partial<InsertSubcontractorCertification>): Promise<SubcontractorCertification | undefined>;
  deleteSubcontractorCertification(id: number): Promise<boolean>;
  getSubcontractorComplianceStatus(id: number): Promise<{ compliant: boolean; issues: string[] }>;

  // Error Log operations
  getErrorLogs(limit?: number): Promise<ErrorLog[]>;
  createErrorLog(errorLog: InsertErrorLog): Promise<ErrorLog>;
  clearErrorLogs(): Promise<void>;

  // Email Log operations
  createEmailLog(emailLogData: InsertEmailLog & { companyId?: number | null }): Promise<EmailLog>;
  getUserEmailLogs(userId: string, limit?: number): Promise<EmailLog[]>;
  getAllEmailLogs(limit?: number): Promise<EmailLog[]>;
  getEmailLogsByType(emailType: string, limit?: number): Promise<EmailLog[]>;
  getEmailLogsByEntity(emailType: string, entityId: number): Promise<EmailLog[]>;

  // Email Queue operations
  getEmailQueueItems(options?: { limit?: number; status?: string; emailType?: string }): Promise<any[]>;
  deleteEmailQueueItem(id: number): Promise<boolean>;

  // Error logs operations
  getErrorLogs(limit?: number): Promise<ErrorLog[]>;
  createErrorLog(errorLogData: InsertErrorLog): Promise<ErrorLog>;
  deleteErrorLog(id: number): Promise<boolean>;
  clearErrorLogs(): Promise<void>;

  // Email Tracking operations
  createEmailTracking(trackingData: InsertEmailTracking): Promise<EmailTracking>;
  getEmailTrackingByToken(trackingToken: string): Promise<EmailTracking | undefined>;
  getEmailTrackingEvents(emailLogId?: number, limit?: number): Promise<EmailTracking[]>;
  getTrackingStats(entityType?: string, entityId?: number): Promise<{
    totalEmails: number;
    totalOpens: number;
    totalDownloads: number;
    openRate: number;
    downloadRate: number;
  }>;
  createTrackingToken(emailLogId: number, entityType: string, entityId: number, recipientEmail: string): Promise<string>;

  // Training Matrix - Job Role operations
  getJobRoles(): Promise<JobRole[]>;
  createJobRole(jobRole: InsertJobRole): Promise<JobRole>;

  // Training Matrix - Employee operations
  getEmployees(): Promise<EmployeeWithDetails[]>;
  getEmployee(id: number): Promise<EmployeeWithDetails | undefined>;
  createEmployee(employee: InsertEmployee): Promise<Employee>;
  updateEmployee(id: number, employee: Partial<InsertEmployee>): Promise<Employee | undefined>;
  deleteEmployee(id: number): Promise<boolean>;

  // Training Matrix - Certification Type operations
  getCertificationTypes(): Promise<CertificationType[]>;
  getCertificationType(id: number): Promise<CertificationType | undefined>;
  createCertificationType(certType: InsertCertificationType): Promise<CertificationType>;
  updateCertificationType(id: number, certType: Partial<InsertCertificationType>): Promise<CertificationType | undefined>;
  deleteCertificationType(id: number): Promise<boolean>;
  getCertificationsByType(certificationTypeId: number): Promise<(EmployeeCertification & { employee: Employee })[]>;

  // Training Matrix - Employee Certification operations
  getEmployeeCertifications(employeeId: number): Promise<EmployeeCertification[]>;
  getAllEmployeeCertifications(): Promise<(EmployeeCertification & { employee: Employee; certificationType: CertificationType })[]>;
  getActiveEmployeeCertificationsForCalendar(): Promise<(EmployeeCertification & { employee: Employee; certificationType: CertificationType })[]>;
  createEmployeeCertification(certification: InsertEmployeeCertification): Promise<EmployeeCertification>;
  updateEmployeeCertification(id: number, certification: Partial<InsertEmployeeCertification>): Promise<EmployeeCertification | undefined>;
  deleteEmployeeCertification(id: number): Promise<boolean>;

  // Emergency PO operations
  getEmergencyPos(): Promise<EmergencyPo[]>;
  getEmergencyPo(id: number): Promise<EmergencyPo | undefined>;
  getEmergencyPoByNumber(epoNumber: string): Promise<EmergencyPo | undefined>;
  createEmergencyPo(emergencyPo: InsertEmergencyPo): Promise<EmergencyPo>;
  updateEmergencyPo(id: number, emergencyPo: Partial<InsertEmergencyPo>): Promise<EmergencyPo | undefined>;
  getUserEmergencyPoCountThisWeek(userId: string): Promise<number>;
  getAllUsersEmergencyPoCountsThisWeek(): Promise<{ userId: string; count: number }[]>;
  generateEmergencyPoNumber(): Promise<string>;
  getEmergencyPosAwaitingReconciliation(): Promise<EmergencyPo[]>;

  // Vehicle operations for Fleet Management
  getVehicles(): Promise<Vehicle[]>;
  getVehicle(id: number): Promise<Vehicle | undefined>;
  createVehicle(vehicle: InsertVehicle): Promise<Vehicle>;
  updateVehicle(id: number, vehicle: Partial<InsertVehicle>): Promise<Vehicle | undefined>;
  deleteVehicle(id: number): Promise<boolean>;

  // System Log operations for activity tracking
  getSystemLogs(options?: {
    limit?: number;
    offset?: number;
    userId?: string;
    action?: string;
    entityType?: string;
    startDate?: Date;
    endDate?: Date;
  }): Promise<{ logs: SystemLog[]; total: number }>;
  createSystemLog(log: InsertSystemLog): Promise<SystemLog>;

  // Compliance - Insurance Documents
  getInsuranceDocuments(): Promise<InsuranceDocument[]>;
  getInsuranceDocumentById(id: number): Promise<InsuranceDocument | undefined>;
  createInsuranceDocument(doc: InsertInsuranceDocument): Promise<InsuranceDocument>;
  updateInsuranceDocument(id: number, doc: Partial<InsertInsuranceDocument>): Promise<InsuranceDocument | undefined>;
  deleteInsuranceDocument(id: number): Promise<boolean>;
  getExpiringDocuments(daysAhead: number): Promise<InsuranceDocument[]>;
  getAllUserEmails(): Promise<string[]>;
  getUsersByRole(role: string): Promise<User[]>;
  getAppSetting<T = unknown>(key: string): Promise<T | undefined>;
  setAppSetting(key: string, value: unknown, updatedBy?: string): Promise<void>;

  // QuickBooks token persistence
  saveQuickBooksTokens(tokens: QuickBooksTokenInput): Promise<{ id: number }[]>;
  updateQuickBooksTokens(tokens: QuickBooksTokenInput): Promise<void>;
}

// Shape used by the QuickBooks OAuth flow (snake_case to match the OAuth client)
export interface QuickBooksTokenInput {
  access_token: string;
  refresh_token: string;
  realmId: string;
  expires_at: Date;
}

export class DatabaseStorage implements IStorage {
  // User operations
  async getUser(id: string): Promise<User | undefined> {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, id));
      return user;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getUser', error instanceof Error ? error : new Error(String(error)), id, undefined, { id });
      throw error;
    }
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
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

  async getUsers(): Promise<User[]> {
    const allUsers = await db.select().from(users);
    return allUsers;
  }

  // Users with access to the active company.
  async getCompanyUsers(): Promise<User[]> {
    return db.select().from(users).where(inArray(users.id, companyUserIds()));
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    try {
      const [user] = await db.select().from(users).where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`).limit(1);
      return user;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getUserByEmail', error instanceof Error ? error : new Error(String(error)), undefined, email);
      throw error;
    }
  }

  async createUser(userData: UpsertUser): Promise<User> {
    try {
      // Generate a random ID if one is not provided
      if (!userData.id) {
        userData.id = crypto.randomUUID();
      }

      const [user] = await db.insert(users).values(userData).returning();
      return user;
    } catch (error) {
      await ErrorLogger.logDatabaseError('createUser', error instanceof Error ? error : new Error(String(error)), userData.id, userData.email ?? undefined, { role: userData.role });
      throw error;
    }
  }

  async updateUser(id: string, userData: Partial<UpsertUser>): Promise<User | undefined> {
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

  // Removes the account. Someone who has approved, ordered or audited anything is
  // part of the record, so their account is deactivated instead and their history kept.
  async deleteUser(id: string): Promise<'deleted' | 'deactivated' | false> {
    if (!(await this.getUser(id))) return false;
    try {
      await inTransaction(async () => {
        await db.delete(notifications).where(eq(notifications.userId, id));
        await db.update(emailLogs).set({ userId: null }).where(eq(emailLogs.userId, id));
        await db.delete(userCompanies).where(eq(userCompanies.userId, id));
        await db.delete(users).where(eq(users.id, id));
      });
      await this.deleteUserSessions(id);
      return 'deleted';
    } catch (error) {
      if ((error as any)?.code !== '23503' && (error as any)?.cause?.code !== '23503') throw error;
      await db.update(users).set({ isActive: false, updatedAt: new Date() }).where(eq(users.id, id));
      await this.deleteUserSessions(id);
      return 'deactivated';
    }
  }

  async getActiveSessions(): Promise<string[]> {
    try {
      // Consider a user "online" if they sent a heartbeat in the last 2 minutes
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
      const activeUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(and(gte(users.lastSeenAt, twoMinutesAgo), eq(users.isActive, true), inArray(users.id, companyUserIds())));
      return activeUsers.map(u => u.id);
    } catch (error) {
      console.error("Error fetching active sessions:", error);
      await ErrorLogger.logDatabaseError('getActiveSessions', error instanceof Error ? error : new Error(String(error)), undefined, undefined, {});
      return [];
    }
  }

  async getOnlineUsers(): Promise<{ id: string; name: string }[]> {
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
        .where(and(gte(users.lastSeenAt, twoMinutesAgo), eq(users.isActive, true), inArray(users.id, companyUserIds())));
      return activeUsers.map(u => ({
        id: u.id,
        name: u.firstName && u.lastName
          ? `${u.firstName} ${u.lastName}`
          : u.email ?? u.id,
      }));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getOnlineUsers', error instanceof Error ? error : new Error(String(error)), undefined, undefined, {});
      throw error;
    }
  }

  async deleteUserSessions(userId: string): Promise<number> {
    try {
      // Delete sessions where the passport user matches, using JSONB query
      const deleted = await db
        .delete(sessions)
        .where(sql`${sessions.sess}->'passport'->>'user' = ${userId}`)
        .returning({ sid: sessions.sid });

      return deleted.length;
    } catch (error) {
      console.error("Error deleting user sessions:", error);
      await ErrorLogger.logDatabaseError('deleteUserSessions', error instanceof Error ? error : new Error(String(error)), userId, undefined, {});
      throw error;
    }
  }

  async updateUserPassword(userId: string, newPassword: string): Promise<User | undefined> {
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
  async createEmailLog(emailLogData: InsertEmailLog & { companyId?: number | null }): Promise<EmailLog> {
    const [emailLog] = await db
      .insert(emailLogs)
      .values({
        ...emailLogData,
        // Background senders (the email queue) pass the company explicitly.
        companyId: 'companyId' in emailLogData ? emailLogData.companyId ?? null : maybeCompanyId() ?? null,
        // Support both legacy and new field names
        entityId: emailLogData.entityId || emailLogData.relatedId,
      })
      .returning();
    return emailLog;
  }

  async getUserEmailLogs(userId: string, limit: number = 50): Promise<EmailLog[]> {
    return await db
      .select()
      .from(emailLogs)
      .where(and(eq(emailLogs.userId, userId), eq(emailLogs.companyId, cid())))
      .orderBy(desc(emailLogs.sentAt))
      .limit(limit);
  }

  async getAllEmailLogs(limit: number = 100): Promise<EmailLog[]> {
    return await db
      .select()
      .from(emailLogs)
      .where(eq(emailLogs.companyId, cid()))
      .orderBy(desc(emailLogs.sentAt))
      .limit(limit);
  }



  // Project operations
  async getProjects(): Promise<Project[]> {
    return db.select().from(projects)
      .where(eq(projects.companyId, cid()))
      .orderBy(desc(projects.createdAt));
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
              sql`LOWER(${supplierItems.itemName}) LIKE ${'%' + term + '%'}`,
              sql`LOWER(${supplierItems.description}) LIKE ${'%' + term + '%'}`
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
              sql`LOWER(${suppliers.name}) LIKE ${'%' + term + '%'}`,
              sql`LOWER(${suppliers.email}) LIKE ${'%' + term + '%'}`
            )
          )
        )
      ))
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

  async getSupplierItem(id: number): Promise<SupplierItem | undefined> {
    const [item] = await db.select().from(supplierItems).where(and(eq(supplierItems.id, id), inArray(supplierItems.supplierId, companySupplierIds())));
    return item;
  }

  async getAllSupplierItemsWithSupplier(): Promise<(SupplierItem & { supplier: Supplier })[]> {
    const results = await db
      .select({
        item: supplierItems,
        supplier: suppliers
      })
      .from(supplierItems)
      .innerJoin(suppliers, eq(supplierItems.supplierId, suppliers.id))
      .where(eq(suppliers.companyId, cid()))
      .orderBy(suppliers.name, supplierItems.itemName);
    
    return results.map(row => ({
      ...row.item,
      supplier: row.supplier!
    }));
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
    const limitVal = options.limit || 25;
    const offsetVal = options.offset || 0;
    const search = options.search?.trim();

    // Build where conditions for search using proper parameterized queries
    const searchConditions = and(
      eq(suppliers.companyId, cid()),
      search
        ? or(
            ilike(supplierItems.itemName, `%${search}%`),
            ilike(supplierItems.description, `%${search}%`),
            ilike(suppliers.name, `%${search}%`)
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

  // Requisition operations
  // Get requisitions by user
  async getRequisitionsByUser(userId: string): Promise<Requisition[]> {
    return db.select().from(requisitions)
      .where(and(eq(requisitions.requestedById, userId), eq(requisitions.companyId, cid())))
      .orderBy(desc(requisitions.createdAt));
  }

  async getRequisitions(): Promise<Requisition[]> {
    return db.select().from(requisitions)
      .where(eq(requisitions.companyId, cid()))
      .orderBy(desc(requisitions.createdAt));
      // Removed limit to show all requisitions
  }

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

  async getRequisitionByNumber(number: string): Promise<Requisition | undefined> {
    const [requisition] = await db.select().from(requisitions).where(and(eq(requisitions.requisitionNumber, number), eq(requisitions.companyId, cid())));
    return requisition;
  }

  // Every record a requisition points at must belong to the active company, and the
  // depot / delivery address must belong to the chosen supplier / project.
  private async assertRequisitionReferences(data: Partial<InsertRequisition>, current?: Requisition): Promise<void> {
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

  async createRequisition(requisitionData: InsertRequisition, items: InsertRequisitionItem[]): Promise<Requisition> {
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
            requisitionNumber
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
      .set({ ...withoutCompany(requisitionData), updatedAt: new Date() })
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
      await this.deleteRequisitionItems(requisitionId);
      if (items.length > 0) await this.createRequisitionItems(requisitionId, items);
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

  // Purchase Order operations
  async getPurchaseOrders(): Promise<PurchaseOrder[]> {
    const poList = await db.select().from(purchaseOrders)
      .where(eq(purchaseOrders.companyId, cid()))
      .orderBy(desc(purchaseOrders.createdAt));
    return poList;
  }

  async getPurchaseOrdersEnriched(): Promise<any[]> {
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

    return results.map(row => ({
      ...row.po,
      depot: row.depotId ? { id: row.depotId, name: row.depotName, email: row.depotEmail } : null,
      supplier: { id: row.supplierId, name: row.supplierName },
      project: { id: row.projectId, name: row.projectName, contractNumber: row.projectContractNumber },
      requisition: { id: row.requisitionId_r, requisitionNumber: row.requisitionNumber, requestedById: row.requestedById, supplierDepotId: row.supplierDepotId, worksType: row.worksType },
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

  async getPurchaseOrderByNumber(poNumber: string): Promise<PurchaseOrder | undefined> {
    const [purchaseOrder] = await db.select().from(purchaseOrders).where(and(eq(purchaseOrders.poNumber, poNumber), eq(purchaseOrders.companyId, cid())));
    return purchaseOrder;
  }

  // PO numbers are unique across all companies, so collision checks look everywhere.
  private async poNumberTaken(poNumber: string): Promise<boolean> {
    const [row] = await db.select({ id: purchaseOrders.id }).from(purchaseOrders).where(eq(purchaseOrders.poNumber, poNumber)).limit(1);
    return !!row;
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

  // Report operations
  async getProjectExpenditures(): Promise<{ projectId: number, projectName: string, totalAmount: string }[]> {
    return db.select({
      projectId: projects.id,
      projectName: projects.name,
      totalAmount: sql<string>`SUM(${purchaseOrders.totalAmount})::text`
    })
    .from(purchaseOrders)
    .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
    .innerJoin(projects, eq(requisitions.projectId, projects.id))
    .where(and(eq(purchaseOrders.companyId, cid()), issuedPo()))
    .groupBy(projects.id, projects.name)
    .orderBy(desc(sql`SUM(${purchaseOrders.totalAmount})`));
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

  async getTopProjectsBySpend(limit: number = 5): Promise<{ projectId: number, projectName: string, totalSpend: number }[]> {
    // The current month in UK time (local-midnight dates turned to ISO shifted a day in summer).
    const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
    const monthStart = `${month}-01`;
    const nextMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 10);

    const result = await db.execute(sql`
      SELECT
        p.id as project_id,
        p.name as project_name,
        COALESCE(SUM(CAST(po.total_amount AS NUMERIC)), 0) as total_spend
      FROM projects p
      LEFT JOIN requisitions r ON r.project_id = p.id
      LEFT JOIN purchase_orders po ON po.requisition_id = r.id
        AND po.status = 'issued'
        AND po.issue_date >= ${monthStart}
        AND po.issue_date < ${nextMonth}
      WHERE p.company_id = ${cid()}
      GROUP BY p.id, p.name
      HAVING COALESCE(SUM(CAST(po.total_amount AS NUMERIC)), 0) > 0
      ORDER BY total_spend DESC
      LIMIT ${limit}
    `);

    return result.rows.map((row: any) => ({
      projectId: Number(row.project_id),
      projectName: row.project_name,
      totalSpend: Number(row.total_spend),
    }));
  }

  async getMonthlyPurchaseTrend(): Promise<{ month: string, totalAmount: string, orderCount: number }[]> {
    return db.select({
      month: sql<string>`TO_CHAR(${purchaseOrders.issueDate}, 'YYYY-MM')`,
      totalAmount: sql<string>`SUM(${purchaseOrders.totalAmount})::text`,
      orderCount: sql<number>`COUNT(*)`
    })
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.companyId, cid()), issuedPo(), sql`${purchaseOrders.issueDate} IS NOT NULL`))
    .groupBy(sql`TO_CHAR(${purchaseOrders.issueDate}, 'YYYY-MM')`)
    .orderBy(sql`TO_CHAR(${purchaseOrders.issueDate}, 'YYYY-MM')`);
  }

  async getUserExpenditures(): Promise<{ userId: string, userName: string, totalAmount: string, requisitionCount: number }[]> {
    return db.select({
      userId: users.id,
      userName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      totalAmount: sql<string>`SUM(${requisitions.totalAmount})::text`,
      requisitionCount: sql<number>`COUNT(${requisitions.id})`
    })
    .from(requisitions)
    .innerJoin(users, eq(requisitions.requestedById, users.id))
    .where(and(inArray(requisitions.status, ['approved', 'processed']), eq(requisitions.companyId, cid())))
    .groupBy(users.id, users.firstName, users.lastName)
    .orderBy(desc(sql`SUM(${requisitions.totalAmount})`));
  }

  // Notification operations
  async getNotifications(userId: string, limit: number = 50): Promise<Notification[]> {
    return await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.companyId, cid())))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
  }

  async getUnreadNotificationCount(userId: string): Promise<number> {
    const result = await db
      .select({ count: count(notifications.id) })
      .from(notifications)
      .where(and(
        eq(notifications.userId, userId),
        eq(notifications.isRead, false),
        eq(notifications.companyId, cid())
      ));
    
    return result[0]?.count || 0;
  }

  async createNotification(notificationData: InsertNotification): Promise<Notification> {
    const [notification] = await db
      .insert(notifications)
      .values({ ...withoutCompany(notificationData), companyId: cid() })
      .returning();
    
    // Broadcast real-time update for notification creation
    const broadcast = (global as any).broadcast;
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

  async markNotificationAsRead(notificationId: number, userId: string): Promise<boolean> {
    const result = await db
      .update(notifications)
      .set({ 
        isRead: true, 
        readAt: new Date() 
      })
      .where(and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId),
        eq(notifications.companyId, cid())
      ))
      .returning();
    
    return result.length > 0;
  }

  async markAllNotificationsAsRead(userId: string): Promise<boolean> {
    const result = await db
      .update(notifications)
      .set({ 
        isRead: true, 
        readAt: new Date() 
      })
      .where(and(
        eq(notifications.userId, userId),
        eq(notifications.isRead, false),
        eq(notifications.companyId, cid())
      ))
      .returning();
    
    return result.length > 0;
  }

  async deleteNotification(notificationId: number, userId: string): Promise<boolean> {
    const result = await db
      .delete(notifications)
      .where(and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId),
        eq(notifications.companyId, cid())
      ))
      .returning();
    
    return result.length > 0;
  }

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

  // Enhanced email queue operations
  async getEmailQueueItems(options: {
    limit?: number;
    status?: string;
    emailType?: string;
  } = {}): Promise<any[]> {
    const { status, emailType } = options;
    const limit = Math.min(500, Math.max(1, options.limit ?? 100));
    
    const conditions = [eq(emailQueue.companyId, cid())];
    if (status) {
      conditions.push(eq(emailQueue.status, status as any));
    }
    if (emailType) {
      conditions.push(eq(emailQueue.emailType, emailType));
    }
    
    if (conditions.length > 0) {
      return await db.select().from(emailQueue)
        .where(and(...conditions))
        .orderBy(desc(emailQueue.createdAt))
        .limit(limit);
    } else {
      return await db.select().from(emailQueue)
        .orderBy(desc(emailQueue.createdAt))
        .limit(limit);
    }
  }

  // Get email logs by type
  async getEmailLogsByType(emailType: string, limit: number = 100): Promise<EmailLog[]> {
    return await db.select().from(emailLogs)
      .where(and(eq(emailLogs.emailType, emailType), eq(emailLogs.companyId, cid())))
      .orderBy(desc(emailLogs.sentAt))
      .limit(limit);
  }

  // Get email logs by entity
  async getEmailLogsByEntity(emailType: string, entityId: number): Promise<EmailLog[]> {
    return await db.select().from(emailLogs)
      .where(and(
        eq(emailLogs.emailType, emailType),
        eq(emailLogs.entityId, entityId),
        eq(emailLogs.companyId, cid())
      ))
      .orderBy(desc(emailLogs.sentAt));
  }

  // Delete email queue item
  async deleteEmailQueueItem(id: number): Promise<boolean> {
    try {
      const [item] = await db.select({ id: emailQueue.id }).from(emailQueue)
        .where(and(eq(emailQueue.id, id), eq(emailQueue.companyId, cid())));
      if (!item) return false;

      // First, update any email logs that reference this queue item to set queueId to null
      await db.update(emailLogs)
        .set({ queueId: null })
        .where(eq(emailLogs.queueId, id));
      
      // Now delete the queue item
      const result = await db.delete(emailQueue).where(eq(emailQueue.id, id));
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      console.error("Error deleting email queue item:", error);
      return false;
    }
  }

  // Project preferred suppliers operations
  async getProjectPreferredSuppliers(projectId: number): Promise<ProjectPreferredSuppliers[]> {
    return await db.select().from(projectPreferredSuppliers)
      .where(and(eq(projectPreferredSuppliers.projectId, projectId), inArray(projectPreferredSuppliers.projectId, companyProjectIds())))
      .orderBy(desc(projectPreferredSuppliers.createdAt));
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

  // Error Log operations
  async getErrorLogs(limit: number = 100): Promise<ErrorLog[]> {
    try {
      return await db
        .select()
        .from(errorLogs)
        .where(companyErrorLogs())
        .orderBy(desc(errorLogs.timestamp))
        .limit(Math.min(Math.max(1, limit), 1000));
    } catch (error) {
      console.error("Error fetching error logs:", error);
      return [];
    }
  }

  async createErrorLog(errorLog: InsertErrorLog): Promise<ErrorLog> {
    const [newErrorLog] = await db
      .insert(errorLogs)
      .values({ ...withoutCompany(errorLog), companyId: maybeCompanyId() ?? null })
      .returning();
    return newErrorLog;
  }

  async deleteErrorLog(id: number): Promise<boolean> {
    try {
      const result = await db.delete(errorLogs).where(and(eq(errorLogs.id, id), companyErrorLogs()));
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      console.error("Error deleting error log:", error);
      return false;
    }
  }

  async clearErrorLogs(): Promise<void> {
    try {
      await db.delete(errorLogs).where(companyErrorLogs());
    } catch (error) {
      console.error("Error clearing error logs:", error);
      throw error;
    }
  }

  // Email Tracking operations
  async createEmailTracking(trackingData: InsertEmailTracking): Promise<EmailTracking> {
    try {
      const [tracking] = await db.insert(emailTracking).values(trackingData).returning();
      return tracking;
    } catch (error) {
      console.error("Error creating email tracking:", error);
      throw error;
    }
  }

  async getEmailTrackingByToken(trackingToken: string): Promise<EmailTracking | undefined> {
    try {
      const [tracking] = await db
        .select()
        .from(emailTracking)
        .where(eq(emailTracking.trackingToken, trackingToken))
        .limit(1);
      return tracking;
    } catch (error) {
      console.error("Error fetching email tracking by token:", error);
      throw error;
    }
  }

  async getEmailTrackingEvents(emailLogId?: number, limit: number = 100): Promise<EmailTracking[]> {
    try {
      const inCompany = inArray(emailTracking.emailLogId, companyEmailLogIds());
      const result = await db
        .select()
        .from(emailTracking)
        .where(emailLogId ? and(inCompany, eq(emailTracking.emailLogId, emailLogId)) : inCompany)
        .orderBy(desc(emailTracking.timestamp))
        .limit(limit);
      
      return result;
    } catch (error) {
      console.error("Error fetching email tracking events:", error);
      throw error;
    }
  }

  async getTrackingStats(entityType?: string, entityId?: number): Promise<{
    totalEmails: number;
    totalOpens: number;
    totalDownloads: number;
    openRate: number;
    downloadRate: number;
  }> {
    try {
      // Build base query for emails
      const emailWhereClause = (entityType && entityId)
        ? and(eq(emailLogs.companyId, cid()), eq(emailLogs.emailType, entityType), eq(emailLogs.entityId, entityId))
        : eq(emailLogs.companyId, cid());
      
      const [emailCount] = await db.select({ count: count() }).from(emailLogs).where(emailWhereClause);
      const totalEmails = emailCount.count;
      
      // Build query for tracking events
      const trackingInCompany = inArray(emailTracking.emailLogId, companyEmailLogIds());
      const trackingWhereClause = (entityType && entityId)
        ? and(trackingInCompany, eq(emailTracking.entityType, entityType), eq(emailTracking.entityId, entityId))
        : trackingInCompany;
      
      const trackingCounts = await db.select({ eventType: emailTracking.eventType, count: count() }).from(emailTracking).where(trackingWhereClause).groupBy(emailTracking.eventType);
      
      const totalOpens = trackingCounts.find(t => t.eventType === 'opened')?.count || 0;
      const totalDownloads = trackingCounts.find(t => t.eventType === 'pdf_downloaded')?.count || 0;
      
      return {
        totalEmails,
        totalOpens,
        totalDownloads,
        openRate: totalEmails > 0 ? (totalOpens / totalEmails) * 100 : 0,
        downloadRate: totalEmails > 0 ? (totalDownloads / totalEmails) * 100 : 0
      };
    } catch (error) {
      console.error("Error fetching tracking stats:", error);
      throw error;
    }
  }

  async createTrackingToken(emailLogId: number, entityType: string, entityId: number, recipientEmail: string): Promise<string> {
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
    } catch (error) {
      console.error("Error creating tracking token:", error);
      throw error;
    }
  }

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

  async getCertificationType(id: number): Promise<CertificationType | undefined> {
    try {
      const [certType] = await db.select().from(certificationTypes).where(eq(certificationTypes.id, id));
      return certType;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getCertificationType', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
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
  private async certificationTypeUsedElsewhere(id: number): Promise<boolean> {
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

  async createEmployeeCertification(certificationData: InsertEmployeeCertification): Promise<EmployeeCertification> {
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

  async updateEmployeeCertification(id: number, certificationData: Partial<InsertEmployeeCertification>): Promise<EmployeeCertification | undefined> {
    try {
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

  // Emergency PO operations
  async getEmergencyPos(): Promise<EmergencyPo[]> {
    try {
      return await db.select().from(emergencyPos).where(eq(emergencyPos.companyId, cid())).orderBy(desc(emergencyPos.createdAt));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmergencyPos', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getEmergencyPo(id: number): Promise<EmergencyPo | undefined> {
    try {
      const [epo] = await db.select().from(emergencyPos).where(and(eq(emergencyPos.id, id), eq(emergencyPos.companyId, cid())));
      return epo;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmergencyPo', error instanceof Error ? error : new Error(String(error)), undefined, String(id));
      throw error;
    }
  }

  async getEmergencyPoByNumber(epoNumber: string): Promise<EmergencyPo | undefined> {
    try {
      const [epo] = await db.select().from(emergencyPos).where(and(eq(emergencyPos.epoNumber, epoNumber), eq(emergencyPos.companyId, cid())));
      return epo;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmergencyPoByNumber', error instanceof Error ? error : new Error(String(error)), undefined, epoNumber);
      throw error;
    }
  }

  // Creates an emergency PO, enforcing the user's weekly limit and numbering under
  // locks so parallel requests can neither exceed the limit nor share a number.
  async createEmergencyPo(epoData: InsertEmergencyPo, weeklyLimit?: number): Promise<EmergencyPo> {
    try {
      if (!(await this.getProject(epoData.projectId))) throw new NotInCompanyError('Project', epoData.projectId);
      if (!(await this.getSupplier(epoData.supplierId))) throw new NotInCompanyError('Supplier', epoData.supplierId);
      if (epoData.supplierDepotId) {
        const depot = await this.getSupplierDepot(epoData.supplierDepotId);
        if (!depot || depot.supplierId !== epoData.supplierId) throw new NotInCompanyError('Supplier depot', epoData.supplierDepotId);
      }
      return await inTransaction(async () => {
        if (weeklyLimit !== undefined && epoData.createdById) {
          await advisoryLock(`epo-user:${epoData.createdById}`);
          const used = await this.getUserEmergencyPoCountThisWeek(epoData.createdById);
          if (used >= weeklyLimit) throw new EmergencyLimitError(weeklyLimit);
        }
        const epoNumber = await this.generateEmergencyPoNumber();
        const [epo] = await db.insert(emergencyPos).values({ ...withoutCompany(epoData), companyId: cid(), epoNumber }).returning();
        return epo;
      });
    } catch (error) {
      if (!(error instanceof EmergencyLimitError)) {
        await ErrorLogger.logDatabaseError('createEmergencyPo', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { projectId: epoData.projectId, supplierId: epoData.supplierId });
      }
      throw error;
    }
  }

  async updateEmergencyPo(id: number, epoData: Partial<InsertEmergencyPo>): Promise<EmergencyPo | undefined> {
    try {
      const [epo] = await db
        .update(emergencyPos)
        .set({ ...withoutCompany(epoData), updatedAt: new Date() })
        .where(and(eq(emergencyPos.id, id), eq(emergencyPos.companyId, cid())))
        .returning();
      return epo;
    } catch (error) {
      await ErrorLogger.logDatabaseError('updateEmergencyPo', error instanceof Error ? error : new Error(String(error)), undefined, String(id), epoData);
      throw error;
    }
  }

  async getUserEmergencyPoCountThisWeek(userId: string): Promise<number> {
    try {
      const result = await db
        .select({ count: count() })
        .from(emergencyPos)
        .where(
          and(
            eq(emergencyPos.createdById, userId),
            eq(emergencyPos.companyId, cid()),
            sql`${emergencyPos.createdAt} >= ${ukWeekStart}`
          )
        );
      
      return result[0]?.count || 0;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getUserEmergencyPoCountThisWeek', error instanceof Error ? error : new Error(String(error)), userId);
      throw error;
    }
  }

  async getAllUsersEmergencyPoCountsThisWeek(): Promise<{ userId: string; count: number }[]> {
    try {
      const result = await db
        .select({ 
          userId: emergencyPos.createdById,
          count: count() 
        })
        .from(emergencyPos)
        .where(and(sql`${emergencyPos.createdAt} >= ${ukWeekStart}`, eq(emergencyPos.companyId, cid())))
        .groupBy(emergencyPos.createdById);
      
      return result.map(r => ({ userId: r.userId ?? '', count: r.count }));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getAllUsersEmergencyPoCountsThisWeek', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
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

  async getEmergencyPosAwaitingReconciliation(): Promise<EmergencyPo[]> {
    try {
      return await db
        .select()
        .from(emergencyPos)
        .where(and(eq(emergencyPos.reconciledInQuickbooks, false), eq(emergencyPos.companyId, cid())))
        .orderBy(desc(emergencyPos.createdAt));
    } catch (error) {
      await ErrorLogger.logDatabaseError('getEmergencyPosAwaitingReconciliation', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  // Vehicle operations for Fleet Management
  async getVehicles(): Promise<Vehicle[]> {
    try {
      return await db.select().from(vehicles).where(eq(vehicles.companyId, cid())).orderBy(vehicles.registration);
    } catch (error) {
      await ErrorLogger.logDatabaseError('getVehicles', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getVehicle(id: number): Promise<Vehicle | undefined> {
    try {
      const [vehicle] = await db.select().from(vehicles).where(and(eq(vehicles.id, id), eq(vehicles.companyId, cid())));
      return vehicle;
    } catch (error) {
      await ErrorLogger.logDatabaseError('getVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id });
      throw error;
    }
  }

  async createVehicle(vehicle: InsertVehicle): Promise<Vehicle> {
    try {
      const [newVehicle] = await db.insert(vehicles).values({ ...withoutCompany(vehicle), companyId: cid() }).returning();
      return newVehicle;
    } catch (error) {
      await ErrorLogger.logDatabaseError('createVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { vehicle });
      throw error;
    }
  }

  async updateVehicle(id: number, vehicle: Partial<InsertVehicle>): Promise<Vehicle | undefined> {
    try {
      const [updatedVehicle] = await db
        .update(vehicles)
        .set({ ...withoutCompany(vehicle), updatedAt: new Date() })
        .where(and(eq(vehicles.id, id), eq(vehicles.companyId, cid())))
        .returning();
      return updatedVehicle;
    } catch (error) {
      await ErrorLogger.logDatabaseError('updateVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id, vehicle });
      throw error;
    }
  }

  async deleteVehicle(id: number): Promise<boolean> {
    try {
      const result = await db.delete(vehicles).where(and(eq(vehicles.id, id), eq(vehicles.companyId, cid())));
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      await ErrorLogger.logDatabaseError('deleteVehicle', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { id });
      throw error;
    }
  }

  // System Log operations for activity tracking
  async getSystemLogs(options?: {
    limit?: number;
    offset?: number;
    userId?: string;
    action?: string;
    entityType?: string;
    startDate?: Date;
    endDate?: Date;
  }): Promise<{ logs: SystemLog[]; total: number }> {
    try {
      const limit = options?.limit || 50;
      const offset = options?.offset || 0;
      
      const conditions = [eq(systemLogs.companyId, cid())];
      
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
    } catch (error) {
      await ErrorLogger.logDatabaseError('getSystemLogs', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async createSystemLog(log: InsertSystemLog): Promise<SystemLog> {
    try {
      const [newLog] = await db.insert(systemLogs).values({ ...withoutCompany(log), companyId: maybeCompanyId() ?? null }).returning();
      return newLog;
    } catch (error) {
      await ErrorLogger.logDatabaseError('createSystemLog', error instanceof Error ? error : new Error(String(error)), undefined, undefined, { log });
      throw error;
    }
  }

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

  async getAllUserEmails(): Promise<string[]> {
    const result = await db.select({ email: users.email }).from(users).where(eq(users.isActive, true));
    return result.map(r => r.email).filter(Boolean) as string[];
  }

  async getUsersByRole(role: string): Promise<User[]> {
    return db.select().from(users).where(and(eq(users.role, role), eq(users.isActive, true), inArray(users.id, companyUserIds())));
  }

  async getAppSetting<T = unknown>(key: string): Promise<T | undefined> {
    const [row] = await db.select().from(appSettings).where(and(eq(appSettings.companyId, cid()), eq(appSettings.key, key)));
    return row?.value as T | undefined;
  }

  async setAppSetting(key: string, value: unknown, updatedBy?: string): Promise<void> {
    await db.insert(appSettings)
      .values({ companyId: cid(), key, value, updatedBy: updatedBy ?? null })
      .onConflictDoUpdate({ target: [appSettings.companyId, appSettings.key], set: { value, updatedBy: updatedBy ?? null, updatedAt: new Date() } });
  }

  // QuickBooks token persistence
  async saveQuickBooksTokens(tokens: QuickBooksTokenInput): Promise<{ id: number }[]> {
    // One QuickBooks connection per company; replace this company's existing tokens
    await db.delete(quickbooksTokens).where(eq(quickbooksTokens.companyId, cid()));

    const inserted = await db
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

    return inserted;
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

export const storage = new DatabaseStorage();