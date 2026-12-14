// Emergency breakdown POs.
import type { EmergencyPo } from "@shared/schema";
import { type Express } from "express";
import { storage, NotInCompanyError, EmergencyLimitError } from "../storage";
import { isAuthenticated } from "../auth";
import { fromZodError } from "zod-validation-error";
import { can, requirePermission, requireAnyPermission } from "../permissions";
import { notifyEmergencyPoCreated } from "../emergencyPoNotify";
import {
  canSeeEmergencyPo,
  emergencyOrderContact,
  emergencyPoRequestSchema,
  visibleEmergencyPos,
  weeklyLimitFor,
} from "@shared/emergencyPo";

export function registerEmergencyPosRoutes(app: Express) {
  // Emergency PO routes
  app.get('/api/emergency-pos', isAuthenticated, requireAnyPermission('emergency.create', 'emergency.view_all'), async (req: any, res) => {
    try {
      // Everyone sees their own; other people's need emergency.view_all.
      const emergencyPos = await storage.getEmergencyPos();
      res.json(visibleEmergencyPos(emergencyPos, req.user.id, await can(req.user, 'emergency.view_all')));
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
        emergencyLimit: weeklyLimitFor(user),
        usedThisWeek: usageByUser[user.id] || 0,
        remaining: Math.max(0, weeklyLimitFor(user) - (usageByUser[user.id] || 0))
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
      // Not found rather than forbidden, so ids can't be probed.
      if (!emergencyPo || !canSeeEmergencyPo(emergencyPo, req.user.id, await can(req.user, 'emergency.view_all'))) {
        return res.status(404).json({ message: "Emergency PO not found" });
      }
      res.json(emergencyPo);
    } catch (error) {
      console.error("Error fetching emergency PO:", error);
      res.status(500).json({ message: "Failed to fetch emergency PO" });
    }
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
      const [user, project, supplier, depot] = await Promise.all([
        storage.getUser(userId),
        storage.getProject(projectId),
        storage.getSupplier(supplierId),
        supplierDepotId ? storage.getSupplierDepot(supplierDepotId) : undefined,
      ]);
      if (!project) {
        return res.status(400).json({ message: "Project not found" });
      }
      if (project.status !== 'active') {
        return res.status(400).json({ message: "This project is not active" });
      }
      if (!supplier) {
        return res.status(400).json({ message: "Supplier not found" });
      }
      if (supplier.status !== 'active') {
        return res.status(400).json({ message: "This supplier is not active" });
      }
      if (supplierDepotId && (!depot || depot.supplierId !== supplierId)) {
        return res.status(400).json({ message: "Supplier depot not found" });
      }
      const createdByName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'Unknown';
      const contact = emergencyOrderContact(supplier, depot);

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
      // run in the background so the user is never waiting on SMTP. emailTo/supplierPhone
      // let the form say honestly where the order is going, or to phone it through.
      res.status(201).json({ ...emergencyPo, emailTo: contact.email, supplierPhone: contact.phone });
      void notifyEmergencyPoCreated({
        epo: emergencyPo,
        project,
        supplier,
        contact,
        createdBy: { id: userId, name: createdByName, email: user?.email },
        ipAddress: req.ip || 'unknown',
        userAgent: req.headers['user-agent'] || undefined,
      });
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
