// Emergency breakdown POs.
import type { EmergencyPo } from "@shared/schema";
import { type Express } from "express";
import { escapeHtml as htmlEscape } from "../htmlEscape";
import { storage, NotInCompanyError, EmergencyLimitError } from "../storage";
import { isAuthenticated } from "../auth";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import { companyName, DEFAULT_EMERGENCY_LIMIT } from "./shared";
import { can, requirePermission, requireAnyPermission } from "../permissions";
import { isDeveloper } from "@shared/permissions";

// Developers have no weekly emergency allowance.
const weeklyLimitFor = (user: { role?: string | null; emergencyLimit?: number | null } | undefined) =>
  isDeveloper(user?.role) ? Number.MAX_SAFE_INTEGER : user?.emergencyLimit ?? DEFAULT_EMERGENCY_LIMIT;

export function registerEmergencyPosRoutes(app: Express) {
  // Emergency PO routes
  app.get('/api/emergency-pos', isAuthenticated, requireAnyPermission('emergency.create', 'emergency.view_all'), async (req: any, res) => {
    try {
      const emergencyPos = await storage.getEmergencyPos();
      res.json(emergencyPos);
    } catch (error) {
      console.error("Error fetching emergency POs:", error);
      res.status(500).json({ message: "Failed to fetch emergency POs" });
    }
  });
  app.get('/api/emergency-pos/awaiting-reconciliation', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'emergency.view_all'))) {
        return res.status(403).json({ message: "Unauthorized to view reconciliation list" });
      }
      const emergencyPos = await storage.getEmergencyPosAwaitingReconciliation();
      res.json(emergencyPos);
    } catch (error) {
      console.error("Error fetching emergency POs awaiting reconciliation:", error);
      res.status(500).json({ message: "Failed to fetch emergency POs" });
    }
  });
  app.get('/api/emergency-pos/quota', isAuthenticated, requirePermission('emergency.create'), async (req: any, res) => {
    try {
      const userId = req.user.id;
      const user = await storage.getUser(userId);
      const usedThisWeek = await storage.getUserEmergencyPoCountThisWeek(userId);
      const limit = weeklyLimitFor(user);
      
      res.json({
        used: usedThisWeek,
        limit: limit,
        remaining: Math.max(0, limit - usedThisWeek),
        canCreate: usedThisWeek < limit
      });
    } catch (error) {
      console.error("Error fetching emergency PO quota:", error);
      res.status(500).json({ message: "Failed to fetch quota" });
    }
  });
  app.get('/api/emergency-pos/weekly-usage', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'emergency.view_all'))) {
        return res.status(403).json({ message: "Unauthorized to view all users' usage" });
      }
      
      const allUsers = await storage.getCompanyUsers();
      const usageCounts = await storage.getAllUsersEmergencyPoCountsThisWeek();
      
      const usageByUser = usageCounts.reduce((acc, item) => {
        acc[item.userId] = item.count;
        return acc;
      }, {} as Record<string, number>);
      
      const usersWithUsage = allUsers.map(user => ({
        userId: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        emergencyLimit: user.emergencyLimit ?? DEFAULT_EMERGENCY_LIMIT,
        usedThisWeek: usageByUser[user.id] || 0,
        remaining: Math.max(0, (user.emergencyLimit ?? DEFAULT_EMERGENCY_LIMIT) - (usageByUser[user.id] || 0))
      }));
      
      res.json(usersWithUsage);
    } catch (error) {
      console.error("Error fetching emergency PO weekly usage:", error);
      res.status(500).json({ message: "Failed to fetch weekly usage" });
    }
  });
  app.get('/api/emergency-pos/:id(\\d+)', isAuthenticated, requireAnyPermission('emergency.create', 'emergency.view_all'), async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid emergency PO ID" });
      }
      
      const emergencyPo = await storage.getEmergencyPo(id);
      if (!emergencyPo) {
        return res.status(404).json({ message: "Emergency PO not found" });
      }
      res.json(emergencyPo);
    } catch (error) {
      console.error("Error fetching emergency PO:", error);
      res.status(500).json({ message: "Failed to fetch emergency PO" });
    }
  });
  const EMERGENCY_PO_MAX_COST = 25000;
  const emergencyPoRequestSchema = z.object({
    projectId: z.coerce.number().int().positive(),
    supplierId: z.coerce.number().int().positive(),
    supplierDepotId: z.coerce.number().int().positive().nullable().optional(),
    plantAsset: z.string().trim().min(1, "Plant/asset is required").max(255),
    breakdownDescription: z.string().trim().min(1, "Breakdown description is required").max(5000),
    estimatedCost: z.string().or(z.number()).transform(v => String(v).trim())
      .refine(v => /^\d+(\.\d{1,2})?$/.test(v), "Estimated cost must be a number with at most 2 decimal places")
      .refine(v => Number(v) > 0, "Estimated cost must be a positive number")
      .refine(v => Number(v) <= EMERGENCY_PO_MAX_COST, `Estimated cost cannot exceed £${EMERGENCY_PO_MAX_COST.toLocaleString()} for an emergency PO. Please contact HQ for authorisation.`),
    confirmationChecked: z.literal(true, { errorMap: () => ({ message: "You must confirm the breakdown statement" }) }),
  });
  app.post('/api/emergency-pos', isAuthenticated, requirePermission('emergency.create'), async (req: any, res) => {
    try {
      const userId = req.user.id;

      // Cheap validation first: reject bad input without touching the database.
      const parsed = emergencyPoRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: fromZodError(parsed.error).message });
      }
      const { projectId, supplierId, supplierDepotId, plantAsset, breakdownDescription, estimatedCost } = parsed.data;

      // The lookups are independent, so run them together.
      const [user, project, supplier] = await Promise.all([
        storage.getUser(userId),
        storage.getProject(projectId),
        storage.getSupplier(supplierId),
      ]);
      if (!project) {
        return res.status(400).json({ message: "Project not found" });
      }
      if (!supplier) {
        return res.status(400).json({ message: "Supplier not found" });
      }
      if (!supplier.categories?.includes('Plant Maintenance')) {
        return res.status(400).json({ message: "Supplier must have 'Plant Maintenance' category for emergency POs" });
      }
      const createdByName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'Unknown';

      let emergencyPo: EmergencyPo;
      try {
        emergencyPo = await storage.createEmergencyPo({
          projectId,
          supplierId,
          supplierDepotId: supplierDepotId || null,
          createdById: userId,
          createdByName,
          plantAsset,
          breakdownDescription,
          estimatedCost,
          confirmationChecked: true,
          status: 'issued'
        }, weeklyLimitFor(user));
      } catch (createError) {
        if (createError instanceof EmergencyLimitError) {
          return res.status(403).json({ message: "Weekly Emergency Limit Reached. Call HQ.", code: "QUOTA_EXCEEDED" });
        }
        if (createError instanceof NotInCompanyError) {
          return res.status(400).json({ message: createError.message });
        }
        throw createError;
      }

      // Respond straight away; logging, notifications, the supplier email and the broadcast
      // run in the background so the user is never waiting on SMTP.
      res.status(201).json(emergencyPo);
      void runEmergencyPoSideEffects();

      async function runEmergencyPoSideEffects() {
      // Log the emergency PO creation to system logs
      try {
        await storage.createSystemLog({
          userId: userId,
          userName: createdByName,
          userEmail: user?.email,
          action: 'emergency_po_created',
          entityType: 'emergency_po',
          entityId: emergencyPo.id,
          entityNumber: emergencyPo.epoNumber,
          details: {
            projectName: project?.name,
            supplierName: supplier?.name,
            plantAsset,
            breakdownDescription,
            estimatedCost
          },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined
        });
      } catch (logError) {
        console.error("Error logging emergency PO creation:", logError);
      }

      // Create notification for all finance users
      try {
        const allFinanceUsers = [
          ...await storage.getUsersByRole('finance'),
          ...await storage.getUsersByRole('financial_controller'),
          ...await storage.getUsersByRole('admin'),
        ];

        await Promise.all(allFinanceUsers.map((financeUser) =>
          storage.createNotification({
            userId: financeUser.id,
            type: 'emergency_po_created',
            title: 'Emergency PO Created',
            message: `${createdByName} created emergency PO ${emergencyPo.epoNumber} for ${plantAsset} at ${project!.name}. Estimated cost: £${parseFloat(estimatedCost).toFixed(2)}`,
            actionUrl: `/orders?tab=emergency&id=${emergencyPo.id}`,
            isRead: false
          })
        ));
      } catch (notifError) {
        console.error("Error creating notifications for finance:", notifError);
      }

      // Send email to supplier
      if (supplier?.email) {
        try {
          const { emailQueueService } = await import('../emailQueue');
          await emailQueueService.sendEmailImmediately({
            to: supplier.email,
            emailType: 'emergency_po',
            entityId: emergencyPo.id,
            createdBy: req.user.id,
            subject: `URGENT: Emergency Breakdown PO ${emergencyPo.epoNumber} - ${await companyName()}`,
            text: `URGENT: Emergency Breakdown PO ${emergencyPo.epoNumber}. Site/Project: ${project?.name || 'Unknown'} (${project?.contractNumber || 'N/A'}). Plant/Asset: ${plantAsset}. Description: ${breakdownDescription}. Not-To-Exceed: £${parseFloat(estimatedCost).toFixed(2)}. Requested By: ${createdByName}. Please respond immediately and proceed with repairs. Quote this PO number on all correspondence and invoices.`,
            html: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background-color: #dc2626; color: white; padding: 20px; text-align: center;">
                  <h1 style="margin: 0;">⚠️ EMERGENCY BREAKDOWN ORDER</h1>
                </div>
                
                <div style="padding: 20px; background-color: #f9fafb; border: 1px solid #e5e7eb;">
                  <p style="font-size: 16px;"><strong>Emergency PO Number:</strong> ${htmlEscape(String(emergencyPo.epoNumber))}</p>
                  
                  <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                    <tr>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Site/Project:</strong></td>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${htmlEscape(String(project?.name || 'Unknown'))} (${htmlEscape(String(project?.contractNumber || 'N/A'))})</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Plant/Asset:</strong></td>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${htmlEscape(plantAsset)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Description:</strong></td>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${htmlEscape(breakdownDescription)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Not-To-Exceed:</strong></td>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white; font-weight: bold; color: #dc2626;">£${htmlEscape(String(parseFloat(estimatedCost).toFixed(2)))}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Requested By:</strong></td>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${htmlEscape(String(createdByName))}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>Date/Time:</strong></td>
                      <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${htmlEscape(String(new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' })))}</td>
                    </tr>
                  </table>
                  
                  <div style="background-color: #fef3c7; border: 1px solid #f59e0b; padding: 15px; border-radius: 5px; margin: 20px 0;">
                    <p style="margin: 0; color: #92400e;"><strong>⚡ URGENT:</strong> This is an emergency breakdown order. Please respond immediately and proceed with repairs.</p>
                  </div>
                  
                  <p style="color: #6b7280; font-size: 14px;">Please quote this PO number on all correspondence and invoices.</p>
                </div>
                
                <div style="padding: 15px; background-color: #1f2937; color: white; text-align: center; font-size: 12px;">
                  <p style="margin: 0;">${htmlEscape(await companyName())} - Procurement System</p>
                </div>
              </div>
            `
          });
          console.log(`Emergency PO ${emergencyPo.epoNumber} email sent to supplier: ${supplier.email}`);
        } catch (emailError) {
          console.error("Error sending emergency PO email to supplier:", emailError);
        }
      }

      // Broadcast WebSocket update
      try {
        if ((global as any).broadcast) {
          (global as any).broadcast({
            type: 'EMERGENCY_PO_CREATED',
            data: emergencyPo
          });
        }
      } catch (wsError) {
        console.error("Error broadcasting WebSocket update:", wsError);
      }
      }
    } catch (error) {
      console.error("Error creating emergency PO:", error);
      if (!res.headersSent) {
        res.status(500).json({ message: "Failed to create emergency PO" });
      }
    }
  });
  app.patch('/api/emergency-pos/:id(\\d+)/reconcile', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'emergency.reconcile'))) {
        return res.status(403).json({ message: "Unauthorized to reconcile" });
      }

      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid emergency PO ID" });
      }
      const existing = await storage.getEmergencyPo(id);
      if (!existing) {
        return res.status(404).json({ message: "Emergency PO not found" });
      }
      if (existing.reconciledInQuickbooks) {
        return res.status(409).json({ message: `Already reconciled by ${existing.reconciledByName || 'another user'}` });
      }

      const user = await storage.getUser(req.user.id);
      const emergencyPo = await storage.updateEmergencyPo(id, {
        reconciledInQuickbooks: true,
        reconciledById: req.user.id,
        reconciledByName: `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email,
        reconciledAt: new Date()
      } as any);

      if (!emergencyPo) {
        return res.status(404).json({ message: "Emergency PO not found" });
      }

      res.json(emergencyPo);
    } catch (error) {
      console.error("Error reconciling emergency PO:", error);
      res.status(500).json({ message: "Failed to reconcile emergency PO" });
    }
  });
}
