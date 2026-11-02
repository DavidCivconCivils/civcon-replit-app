// Settings: roles & permissions matrix and the active company's details.
import { type Express } from "express";
import { storage } from "../storage";
import { isAuthenticated } from "../auth";
import { can, requirePermission, getPermissionsForRole, getOverrides, invalidatePermissionCache } from "../permissions";
import { ROLES, ROLE_META, PERMISSIONS, PERMISSION_MODULES, isKnownRole, isKnownPermission, getPermissionDef, isGrantedByDefault, hasFullAccess } from "@shared/permissions";
import { companySettingsUpdateSchema } from "@shared/schema";

export function registerSettingsRoutes(app: Express) {
  // ---- Roles & permissions -------------------------------------------------------------
  // The signed-in user's own permissions, used by the client to show or hide features.
  app.get('/api/permissions/me', isAuthenticated, async (req: any, res) => {
    try {
      const permissions = await getPermissionsForRole(req.user.role);
      res.json({ role: req.user.role, permissions: Array.from(permissions) });
    } catch (error) {
      console.error('Error fetching own permissions:', error);
      res.status(500).json({ message: "Failed to fetch permissions" });
    }
  });

  // Administrator overview: every role, every permission and the current matrix.
  app.get('/api/permissions', isAuthenticated, requirePermission('permissions.manage'), async (_req: any, res) => {
    try {
      const [users, overrides] = await Promise.all([storage.getUsers(), getOverrides()]);
      const matrix: Record<string, Record<string, boolean>> = {};
      const roles = await Promise.all(ROLES.map(async (role) => {
        const held = await getPermissionsForRole(role);
        matrix[role] = Object.fromEntries(PERMISSIONS.map((p) => [p.key, held.has(p.key)]));
        return {
          role,
          label: ROLE_META[role].label,
          description: ROLE_META[role].description,
          userCount: users.filter((u) => u.role === role && u.isActive !== false).length,
          grantedCount: held.size,
          customised: overrides.get(role) ? Array.from(overrides.get(role)!.entries()).some(([k, v]) => v !== isGrantedByDefault(role, k)) : false,
        };
      }));
      res.json({
        roles,
        modules: PERMISSION_MODULES,
        permissions: PERMISSIONS.map(({ key, label, description, module, adminOnly }) => ({ key, label, description, module, adminOnly: !!adminOnly })),
        matrix,
      });
    } catch (error) {
      console.error('Error fetching permission matrix:', error);
      res.status(500).json({ message: "Failed to fetch permissions" });
    }
  });

  app.put('/api/permissions', isAuthenticated, requirePermission('permissions.manage'), async (req: any, res) => {
    try {
      const changes = req.body?.changes;
      if (!Array.isArray(changes) || changes.length === 0 || changes.length > 1000) {
        return res.status(400).json({ message: "Provide a list of changes" });
      }
      const valid: { role: string; permission: string; granted: boolean }[] = [];
      for (const change of changes) {
        const { role, permission, granted } = change ?? {};
        if (!isKnownRole(role) || !isKnownPermission(permission) || typeof granted !== 'boolean') {
          return res.status(400).json({ message: "Invalid role, permission or value" });
        }
        if (hasFullAccess(role)) {
          return res.status(400).json({ message: "Administrator and Developer permissions cannot be changed" });
        }
        if (getPermissionDef(permission)?.adminOnly && granted) {
          return res.status(400).json({ message: `"${getPermissionDef(permission)!.label}" can only be held by Administrators` });
        }
        valid.push({ role, permission, granted });
      }
      const name = [req.user.firstName, req.user.lastName].filter(Boolean).join(' ') || req.user.email;
      await storage.setRolePermissions(valid, name);
      invalidatePermissionCache();
      try {
        await storage.createSystemLog({
          userId: req.user.id,
          userName: name,
          userEmail: req.user.email,
          action: 'permissions_updated',
          entityType: 'role_permissions',
          details: { changes: valid },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined,
        });
      } catch (logError) {
        console.error('Error logging permission change:', logError);
      }
      res.json({ updated: valid.length });
    } catch (error) {
      console.error('Error updating permissions:', error);
      res.status(500).json({ message: "Failed to update permissions" });
    }
  });

  app.post('/api/permissions/reset', isAuthenticated, requirePermission('permissions.manage'), async (req: any, res) => {
    try {
      const role = req.body?.role;
      if (!isKnownRole(role) || hasFullAccess(role)) {
        return res.status(400).json({ message: "Choose a role other than Administrator or Developer" });
      }
      await storage.resetRolePermissions(role);
      invalidatePermissionCache();
      const name = [req.user.firstName, req.user.lastName].filter(Boolean).join(' ') || req.user.email;
      try {
        await storage.createSystemLog({
          userId: req.user.id,
          userName: name,
          userEmail: req.user.email,
          action: 'permissions_reset',
          entityType: 'role_permissions',
          details: { role },
          ipAddress: req.ip || 'unknown',
          userAgent: req.headers['user-agent'] || undefined,
        });
      } catch (logError) {
        console.error('Error logging permission reset:', logError);
      }
      res.json({ reset: role });
    } catch (error) {
      console.error('Error resetting permissions:', error);
      res.status(500).json({ message: "Failed to reset permissions" });
    }
  });

  app.get('/api/company-settings', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'company_settings.manage'))) {
      return res.status(403).json({ message: "Access denied" });
    }
    try {
      res.json(await storage.getCompanySettings());
    } catch (error) {
      console.error('Error fetching company settings:', error);
      res.status(500).json({ message: "Failed to fetch company settings" });
    }
  });

  app.put('/api/company-settings', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'company_settings.manage'))) {
      return res.status(403).json({ message: "Access denied" });
    }
    const parsed = companySettingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message || "Invalid company settings" });
    }
    try {
      const name = [req.user.firstName, req.user.lastName].filter(Boolean).join(' ') || req.user.email;
      res.json(await storage.updateCompanySettings(parsed.data, name));
    } catch (error) {
      console.error('Error updating company settings:', error);
      res.status(500).json({ message: "Failed to update company settings" });
    }
  });
}
