import type { User, Project, ProjectDeliveryAddress, Supplier, SupplierDepot, Requisition, RequisitionItem, PurchaseOrder, SupplierItem, EmailLog, Notification, Subcontractor, SubcontractorCertification, ProjectPreferredSuppliers, ErrorLog, PurchaseOrderAuditTrail, JobRole, Employee, EmployeeWithDetails, CertificationType, EmployeeCertification, EmergencyPo, Vehicle, SystemLog, InsuranceDocument, InsertInsuranceDocument, UpsertUser, InsertProject, InsertProjectDeliveryAddress, InsertSupplier, InsertSupplierDepot, InsertRequisition, InsertRequisitionItem, InsertPurchaseOrder, InsertSupplierItem, InsertEmailLog, InsertNotification, InsertSubcontractor, InsertSubcontractorCertification, InsertProjectPreferredSuppliers, InsertErrorLog, InsertPurchaseOrderAuditTrail, InsertJobRole, InsertEmployee, InsertCertificationType, InsertEmployeeCertification, InsertEmergencyPo, InsertVehicle, InsertSystemLog, RolePermission, CompanySettings, CompanySettingsUpdate, passwordResetTokens, quickbooksTokens } from "@shared/schema";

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
  createRequisition(requisition: InsertRequisition, items: InsertRequisitionItem[]): Promise<Requisition & { duplicate?: boolean }>;
  updateRequisition(id: number, requisition: Partial<InsertRequisition>): Promise<Requisition | undefined>;
  transitionRequisitionStatus(id: number, expectedStatuses: string[], data: Partial<InsertRequisition>): Promise<Requisition | undefined>;
  replaceRequisitionItems(requisitionId: number, items: InsertRequisitionItem[]): Promise<void>;
  getRequisitionItems(requisitionId: number): Promise<RequisitionItem[]>;
  createRequisitionItems(requisitionId: number, items: InsertRequisitionItem[]): Promise<void>;
  deleteRequisitionItems(requisitionId: number): Promise<void>;

  getPurchaseOrder(id: number): Promise<PurchaseOrder | undefined>;
  getRecentPoNumbers(limit: number): Promise<string[]>;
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

  // Training Matrix - Job Role operations
  getJobRoles(): Promise<JobRole[]>;
  createJobRole(jobRole: InsertJobRole): Promise<JobRole>;

  // Training Matrix - Employee operations
  getEmployees(): Promise<EmployeeWithDetails[]>;
  getEmployee(id: number): Promise<EmployeeWithDetails | undefined>;
  createEmployee(employee: InsertEmployee): Promise<Employee>;
  updateEmployee(id: number, employee: Partial<InsertEmployee>): Promise<Employee | undefined>;
  /** Marks every active employee linked to this login account inactive (all companies); returns how many changed. */
  deactivateEmployeesForUser(userId: string): Promise<number>;
  deleteEmployee(id: number): Promise<boolean>;

  // Training Matrix - Certification Type operations
  getCertificationTypes(): Promise<CertificationType[]>;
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
  updateVehicleTracking(id: number, fields: import("./vehicles").VehicleTrackingFields): Promise<void>;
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
  getUsersByRole(role: string): Promise<User[]>;
  getAppSetting<T = unknown>(key: string): Promise<T | undefined>;
  setAppSetting(key: string, value: unknown, updatedBy?: string): Promise<void>;

  // Password reset tokens (self-service)
  getUserByEmailCaseInsensitive(email: string): Promise<User | undefined>;
  createPasswordResetToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  getPasswordResetToken(tokenHash: string): Promise<typeof passwordResetTokens.$inferSelect | undefined>;
  consumePasswordResetToken(tokenHash: string): Promise<typeof passwordResetTokens.$inferSelect | undefined>;
  markPasswordResetTokenUsed(id: number): Promise<void>;
  deletePasswordResetTokensForUser(userId: string): Promise<void>;

  // Roles & permissions, company details and QuickBooks tokens
  getRolePermissionOverrides(): Promise<RolePermission[]>;
  setRolePermissions(changes: { role: string; permission: string; granted: boolean }[], updatedByName: string): Promise<void>;
  resetRolePermissions(role: string): Promise<void>;
  getCompanySettings(): Promise<CompanySettings>;
  updateCompanySettings(data: CompanySettingsUpdate, updatedByName: string): Promise<CompanySettings>;
  getQuickBooksTokens(): Promise<typeof quickbooksTokens.$inferSelect | undefined>;
  saveQuickBooksTokens(tokens: QuickBooksTokenInput): Promise<{ id: number }[]>;
  updateQuickBooksTokens(tokens: QuickBooksTokenInput): Promise<void>;
  clearQuickBooksTokens(): Promise<void>;
}

// Shape used by the QuickBooks OAuth flow (snake_case to match the OAuth client)
export interface QuickBooksTokenInput {
  access_token: string;
  refresh_token: string;
  realmId: string;
  expires_at: Date;
}
