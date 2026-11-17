// Training matrix: employees, job roles, certification types, certificates, import.
import { type Express } from "express";
import { escapeHtml as htmlEscape } from "../htmlEscape";
import { londonToday } from "@shared/trainingImport";
import { expiryStatus } from "@shared/expiry";
import { storage, InUseError } from "../storage";
import { isAuthenticated } from "../auth";
import { insertJobRoleSchema, insertEmployeeSchema, insertCertificationTypeSchema, insertEmployeeCertificationSchema } from "@shared/schema";
import { z, ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { sendEmail } from "../email";
import { txDb as db } from "../dbTransaction";
import ErrorLogger from "../errorLogger";
import { trainingImportRequestSchema, runTrainingImport } from "../trainingImport";
import { companyName, companyComplianceEmail, formatDate } from "./shared";
import { can, requirePermission } from "../permissions";

// Status is a closed list: a typo such as "Active" would silently drop an employee from every alert.
const employeeRequestSchema = insertEmployeeSchema.extend({ status: z.enum(["active", "inactive"]).default("active") });

export function registerTrainingRoutes(app: Express) {
  // Training Matrix - Job Role routes
  app.get('/api/training/job-roles', isAuthenticated, requirePermission('training.view'), async (req: any, res) => {
    try {
      const jobRoles = await storage.getJobRoles();
      res.json(jobRoles);
    } catch (error) {
      console.error("Failed to fetch job roles:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to fetch job roles" });
    }
  });
  app.post('/api/training/job-roles', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can add job roles" });
      }

      const validatedData = insertJobRoleSchema.parse(req.body);
      const jobRole = await storage.createJobRole(validatedData);
      res.json(jobRole);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to create job role:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to create job role" });
    }
  });
  // Training Matrix - Employee routes
  app.get('/api/training/employees', isAuthenticated, requirePermission('training.view'), async (req: any, res) => {
    try {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
      const employees = await storage.getEmployees();
      res.json(employees);
    } catch (error) {
      console.error("Failed to fetch employees:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to fetch employees" });
    }
  });
  app.get('/api/training/employees/:id(\\d+)', isAuthenticated, requirePermission('training.view'), async (req, res) => {
    try {
      const employee = await storage.getEmployee(Number(req.params.id));
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      res.json(employee);
    } catch (error) {
      console.error("Failed to fetch employee:", error);
      res.status(500).json({ message: "Failed to fetch employee" });
    }
  });
  app.post('/api/training/employees', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can add employees" });
      }

      const validatedData = employeeRequestSchema.parse(req.body);
      if (validatedData.userId && !(await storage.getUser(validatedData.userId))) {
        return res.status(400).json({ message: "The linked user account does not exist" });
      }
      const employee = await storage.createEmployee(validatedData);
      res.json(employee);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to create employee:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to create employee" });
    }
  });
  app.put('/api/training/employees/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can update employees" });
      }

      const validatedData = employeeRequestSchema.partial().parse(req.body);
      if (validatedData.userId && !(await storage.getUser(validatedData.userId))) {
        return res.status(400).json({ message: "The linked user account does not exist" });
      }
      const employee = await storage.updateEmployee(Number(req.params.id), validatedData);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      res.json(employee);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to update employee:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to update employee" });
    }
  });
  app.delete('/api/training/employees/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can delete employees" });
      }

      if (!(await storage.deleteEmployee(Number(req.params.id)))) {
        return res.status(404).json({ message: "Employee not found" });
      }
      res.json({ message: "Employee deleted successfully" });
    } catch (error) {
      console.error("Failed to delete employee:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to delete employee" });
    }
  });
  app.post('/api/training/employees/:id(\\d+)/send-reminder', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.send_reminders'))) {
        return res.status(403).json({ message: "You don't have permission to send reminders" });
      }

      const employeeId = Number(req.params.id);
      const employee = await storage.getEmployee(employeeId);
      
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }

      if (employee.status !== "active") {
        return res.status(400).json({ message: "Reminders can't be sent to inactive employees" });
      }

      if (!employee.email) {
        return res.status(400).json({ message: "Employee has no email address on file" });
      }

      const certifications = await storage.getEmployeeCertifications(employeeId);
      const certTypes = await storage.getCertificationTypes();
      
      const certTypesMap = new Map(certTypes.map(ct => [ct.id, ct]));
      
      const certificationsWithTypes = certifications.map(cert => ({
        ...cert,
        certificationType: certTypesMap.get(cert.certificationTypeId) ?? { name: 'Unknown certification' }
      }));
      
      const expiredCerts = certificationsWithTypes.filter(cert => expiryStatus(cert.expiryDate) === "expired");
      const expiringSoonCerts = certificationsWithTypes.filter(cert => expiryStatus(cert.expiryDate) === "due_soon");
      const validCerts = certificationsWithTypes.filter(cert => expiryStatus(cert.expiryDate) === "ok");

      let emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #1e40af;">Certification Status Reminder</h2>
          <p>Hi ${htmlEscape(String(employee.firstName))},</p>
          <p>This is a reminder about your certification status:</p>
      `;

      if (expiredCerts.length > 0) {
        emailHtml += `
          <div style="background-color: #fee2e2; border-left: 4px solid #dc2626; padding: 12px; margin: 16px 0;">
            <h3 style="color: #dc2626; margin-top: 0;">⚠️ Expired Certifications (${expiredCerts.length})</h3>
            <ul style="margin: 8px 0;">
              ${expiredCerts.map(cert => `
                <li><strong>${htmlEscape(cert.certificationType.name)}</strong> - Expired on ${htmlEscape(formatDate(cert.expiryDate))}</li>
              `).join('')}
            </ul>
            <p style="color: #991b1b; margin-bottom: 0;"><strong>Action Required:</strong> Please renew these certifications as soon as possible.</p>
          </div>
        `;
      }

      if (expiringSoonCerts.length > 0) {
        emailHtml += `
          <div style="background-color: #fed7aa; border-left: 4px solid #ea580c; padding: 12px; margin: 16px 0;">
            <h3 style="color: #ea580c; margin-top: 0;">⏰ Expiring Soon (${expiringSoonCerts.length})</h3>
            <ul style="margin: 8px 0;">
              ${expiringSoonCerts.map(cert => `
                <li><strong>${htmlEscape(cert.certificationType.name)}</strong> - Expires on ${htmlEscape(formatDate(cert.expiryDate))}</li>
              `).join('')}
            </ul>
            <p style="color: #c2410c; margin-bottom: 0;"><strong>Action Recommended:</strong> Plan to renew these certifications within the next 30 days.</p>
          </div>
        `;
      }

      if (validCerts.length > 0) {
        emailHtml += `
          <div style="background-color: #d1fae5; border-left: 4px solid #10b981; padding: 12px; margin: 16px 0;">
            <h3 style="color: #10b981; margin-top: 0;">✓ Valid Certifications (${validCerts.length})</h3>
            <ul style="margin: 8px 0;">
              ${validCerts.map(cert => `
                <li><strong>${htmlEscape(cert.certificationType.name)}</strong> - Expires on ${htmlEscape(formatDate(cert.expiryDate))}</li>
              `).join('')}
            </ul>
          </div>
        `;
      }

      if (certifications.length === 0) {
        emailHtml += `
          <div style="background-color: #f3f4f6; border-left: 4px solid #6b7280; padding: 12px; margin: 16px 0;">
            <p style="color: #374151; margin: 0;">No certifications on record. Please contact your supervisor if you believe this is an error.</p>
          </div>
        `;
      }

      emailHtml += `
          <p style="margin-top: 24px;">If you have any questions or need assistance with certification renewal, please contact your supervisor.</p>
          <p style="color: #6b7280; font-size: 12px; margin-top: 32px; border-top: 1px solid #e5e7eb; padding-top: 16px;">
            This is an automated message from the ${htmlEscape(await companyName())} Training Matrix system.
          </p>
        </div>
      `;

      const result = await sendEmail({
        to: employee.email,
        cc: await companyComplianceEmail(),
        subject: `Certification Status Reminder - ${employee.firstName} ${employee.lastName}`,
        html: emailHtml,
        text: `Hi ${employee.firstName}, this is a reminder about your certification status. Please check your email for details.`,
        emailType: 'certification_reminder',
        entityId: employeeId,
        createdBy: req.user.id
      });
      if (!result?.success) {
        return res.status(502).json({ message: "The reminder email could not be sent. Please try again later." });
      }

      res.json({ message: "Reminder email sent successfully" });
    } catch (error) {
      console.error("Failed to send reminder:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to send reminder" });
    }
  });
  // Training Matrix - Certification Type routes
  app.get('/api/training/certification-types', isAuthenticated, requirePermission('training.view'), async (req: any, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const certTypes = await storage.getCertificationTypes();
      res.json(certTypes);
    } catch (error) {
      console.error("Failed to fetch certification types:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to fetch certification types" });
    }
  });
  app.post('/api/training/certification-types', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can add certification types" });
      }

      const validatedData = insertCertificationTypeSchema.parse(req.body);
      const certType = await storage.createCertificationType(validatedData);
      res.json(certType);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to create certification type:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to create certification type" });
    }
  });
  app.post('/api/training/certification-types/find-or-create', isAuthenticated, requirePermission('training.manage'), async (req: any, res) => {
    try {
      const { scheme, category, variant, name, validityPeriodMonths, description } = req.body;

      // Find existing certification type with matching scheme, category, and variant
      const existingType = await storage.findCertificationTypeByHierarchy(
        scheme,
        category,
        variant || null
      );

      if (existingType) {
        return res.json(existingType);
      }

      // Create new certification type
      const validatedData = insertCertificationTypeSchema.parse({
        scheme,
        category,
        variant: variant || null,
        name,
        validityPeriodMonths: validityPeriodMonths || null,
        description: description || null,
        isRequired: false,
        sortOrder: 0
      });

      const certType = await storage.createCertificationType(validatedData);
      res.json(certType);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to find or create certification type:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to find or create certification type" });
    }
  });
  app.put('/api/training/certification-types/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can update certification types" });
      }

      const validatedData = insertCertificationTypeSchema.partial().parse(req.body);
      const certType = await storage.updateCertificationType(Number(req.params.id), validatedData);
      if (!certType) {
        return res.status(404).json({ message: "Certification type not found" });
      }
      res.json(certType);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      if (error instanceof InUseError) {
        return res.status(409).json({ message: error.message });
      }
      console.error("Failed to update certification type:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to update certification type" });
    }
  });
  app.delete('/api/training/certification-types/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can delete certification types" });
      }

      if (!(await storage.deleteCertificationType(Number(req.params.id)))) {
        return res.status(404).json({ message: "Certification type not found" });
      }
      res.json({ message: "Certification type deleted successfully" });
    } catch (error) {
      if (error instanceof InUseError) {
        return res.status(409).json({ message: error.message });
      }
      console.error("Failed to delete certification type:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to delete certification type" });
    }
  });
  app.get('/api/training/certification-types/:id(\\d+)/employees', isAuthenticated, requirePermission('training.view'), async (req, res) => {
    try {
      const certificationTypeId = Number(req.params.id);
      if (isNaN(certificationTypeId)) {
        return res.status(400).json({ message: "Invalid certification type ID" });
      }
      
      const certifications = await storage.getCertificationsByType(certificationTypeId);
      
      // Log if any certifications are missing employee data
      const missingEmployees = certifications.filter(cert => !cert.employee);
      if (missingEmployees.length > 0) {
        console.warn(`Found ${missingEmployees.length} certifications without employee data for certification type ${certificationTypeId}`);
      }
      
      res.json(certifications);
    } catch (error) {
      console.error("Failed to fetch employees with certification:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), 
        req.user?.id, req.user?.email, req.originalUrl, { 
        endpoint: req.path, method: req.method, statusCode: 500 
      });
      res.status(500).json({ message: "Failed to fetch employees with certification" });
    }
  });
  // Training Matrix - Employee Certification routes
  app.get('/api/training/certifications', isAuthenticated, requirePermission('training.view'), async (req: any, res) => {
    try {
      const certifications = await storage.getAllEmployeeCertifications();
      res.json(certifications);
    } catch (error) {
      console.error("Failed to fetch certifications:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to fetch certifications" });
    }
  });
  app.get('/api/training/employees/:id(\\d+)/certifications', isAuthenticated, requirePermission('training.view'), async (req, res) => {
    try {
      const certifications = await storage.getEmployeeCertifications(Number(req.params.id));
      res.json(certifications);
    } catch (error) {
      console.error("Failed to fetch employee certifications:", error);
      res.status(500).json({ message: "Failed to fetch employee certifications" });
    }
  });
  app.post('/api/training/certifications', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can add certifications" });
      }

      const validatedData = insertEmployeeCertificationSchema.parse(req.body);
      const certification = await storage.createEmployeeCertification(validatedData);
      res.json(certification);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to create certification:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to create certification" });
    }
  });
  app.put('/api/training/certifications/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can update certifications" });
      }

      const validatedData = insertEmployeeCertificationSchema.partial().parse(req.body);
      const certification = await storage.updateEmployeeCertification(Number(req.params.id), validatedData);
      if (!certification) {
        return res.status(404).json({ message: "Certification not found" });
      }
      res.json(certification);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to update certification:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to update certification" });
    }
  });
  app.delete('/api/training/certifications/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can delete certifications" });
      }

      if (!(await storage.deleteEmployeeCertification(Number(req.params.id)))) {
        return res.status(404).json({ message: "Certification not found" });
      }
      res.json({ message: "Certification deleted successfully" });
    } catch (error) {
      console.error("Failed to delete certification:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to delete certification" });
    }
  });
  // Training Matrix - bulk import of operatives' cards/tickets from CSV or Excel.
  // dryRun=true returns the preview; dryRun=false applies it in one transaction.
  app.post('/api/training/import', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'training.manage'))) {
        return res.status(403).json({ message: "Only admin users can import certifications" });
      }

      const request = trainingImportRequestSchema.parse(req.body);
      const summary = await runTrainingImport(db, request, londonToday());
      res.json(summary);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to import certifications:", error);
      await ErrorLogger.logError(error instanceof Error ? error : new Error(String(error)), req.user?.id, req.user?.email, req.originalUrl, { endpoint: req.path, method: req.method, statusCode: 500 });
      res.status(500).json({ message: "Failed to import certifications" });
    }
  });
}
