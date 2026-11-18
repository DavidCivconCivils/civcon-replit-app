// Suppliers: create, edit, delete, merge, audit trail, import/export.
import { type Express } from "express";
import { storage, InUseError } from "../storage";
import { isAuthenticated } from "../auth";
import { z, ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { createCacheMiddleware, invalidateCache } from "../middleware/caching";
import { csvCell, supplierRequestSchema, getClientIp, createSupplierWithDefaults } from "./shared";
import { can, requirePermission } from "../permissions";

export function registerSuppliersRoutes(app: Express) {
  // Supplier routes
  app.get('/api/suppliers', isAuthenticated, requirePermission('suppliers.view'), createCacheMiddleware({ maxAge: 120 }), async (req: any, res) => {
    try {
      const { search } = req.query;
      
      // If search term is provided, use search, otherwise return all suppliers
      const suppliers = search 
        ? await storage.searchSuppliers(search) 
        : await storage.getSuppliers();
        
      res.json(suppliers);
    } catch (error) {
      console.error("Error fetching suppliers:", error);
      res.status(500).json({ message: "Failed to fetch suppliers" });
    }
  });
  app.get('/api/suppliers/:id(\\d+)', isAuthenticated, requirePermission('suppliers.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const supplier = await storage.getSupplier(id);
      if (!supplier) {
        return res.status(404).json({ message: "Supplier not found" });
      }
      
      res.json(supplier);
    } catch (error) {
      console.error("Error fetching supplier:", error);
      res.status(500).json({ message: "Failed to fetch supplier" });
    }
  });
  app.post('/api/suppliers', isAuthenticated, requirePermission('suppliers.create'), async (req: any, res) => {
    try {
      const supplierData = supplierRequestSchema.parse(req.body);

      // Server-side duplicate email detection
      const duplicateEmailSupplier = await storage.findSupplierByEmail(supplierData.email);
      
      if (duplicateEmailSupplier) {
        return res.status(409).json({
          message: `This email is already used by "${duplicateEmailSupplier.name}". Would you like to merge these suppliers instead?`,
          isDuplicate: true,
          existingSupplier: {
            id: duplicateEmailSupplier.id,
            name: duplicateEmailSupplier.name
          }
        });
      }
      
      const supplier = await createSupplierWithDefaults({ ...supplierData, createdBy: req.user.id, userId: req.user.id });
      
      invalidateCache('/api/suppliers');
      invalidateCache('/api/dashboard');
      res.status(201).json(supplier);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating supplier:", error);
      res.status(500).json({ message: "Failed to create supplier" });
    }
  });
  app.put('/api/suppliers/:id(\\d+)', isAuthenticated, requirePermission('suppliers.edit'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const supplierData = supplierRequestSchema.partial().parse(req.body);
      
      // Server-side duplicate email detection (if email is being updated)
      if (supplierData.email) {
        const duplicateEmailSupplier = await storage.findSupplierByEmail(supplierData.email, id);
        
        if (duplicateEmailSupplier) {
          return res.status(409).json({
            message: `This email is already used by "${duplicateEmailSupplier.name}". Would you like to merge these suppliers instead?`,
            isDuplicate: true,
            existingSupplier: {
              id: duplicateEmailSupplier.id,
              name: duplicateEmailSupplier.name
            }
          });
        }
      }
      
      const updatedSupplier = await storage.updateSupplier(id, supplierData, {
        userId: req.user!.id,
        ipAddress: getClientIp(req),
        userAgent: req.get('User-Agent'),
        changeReason: req.body.changeReason
      });
      
      if (!updatedSupplier) {
        return res.status(404).json({ message: "Supplier not found" });
      }
      
      // Change tracking disabled - trackChange function not available
      
      // Check if supplier has a main depot, if not create one with updated details
      const existingDepots = await storage.getSupplierDepots(id);
      const mainDepot = existingDepots.find(depot => depot.isMain);
      
      if (!mainDepot && updatedSupplier.address && updatedSupplier.email) {
        // Create main depot if it doesn't exist
        const initialDepotData = {
          supplierId: id,
          name: `${updatedSupplier.name} - Main`,
          address: updatedSupplier.address,
          email: updatedSupplier.email,
          phone: updatedSupplier.phone || "",
          contactPerson: updatedSupplier.contactPerson || "",
          isMain: true
        };
        await storage.createSupplierDepot(initialDepotData);
      } else if (mainDepot) {
        // Update main depot with new supplier contact details
        const updatedDepotData: any = {};
        if (supplierData.address) updatedDepotData.address = supplierData.address;
        if (supplierData.email) updatedDepotData.email = supplierData.email;
        if (supplierData.phone !== undefined) updatedDepotData.phone = supplierData.phone || "";
        if (supplierData.contactPerson !== undefined) updatedDepotData.contactPerson = supplierData.contactPerson || "";
        
        if (Object.keys(updatedDepotData).length > 0) {
          await storage.updateSupplierDepot(mainDepot.id, updatedDepotData);
        }
      }
      
      invalidateCache('/api/suppliers');
      invalidateCache('/api/dashboard');
      res.json(updatedSupplier);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating supplier:", error);
      res.status(500).json({ message: "Failed to update supplier" });
    }
  });
  app.delete('/api/suppliers/:id(\\d+)', isAuthenticated, requirePermission('suppliers.delete'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const result = await storage.deleteSupplier(id);
      
      if (result.requiresConfirmation) {
        return res.status(400).json({ 
          message: result.message,
          requiresConfirmation: true
        });
      }
      
      if (!result.success) {
        return res.status(404).json({ message: "Supplier not found" });
      }
      
      invalidateCache('/api/suppliers');
      invalidateCache('/api/dashboard');
      res.status(204).end();
    } catch (error) {
      if (error instanceof InUseError) {
        return res.status(409).json({ message: error.message });
      }
      console.error("Error deleting supplier:", error);
      res.status(500).json({ message: "Failed to delete supplier" });
    }
  });
  // Supplier audit trail routes
  app.get('/api/suppliers/audit-trail', isAuthenticated, async (req, res) => {
    try {
      // Check if user is admin or finance (FC outranks finance — included)
      if (!(await can(req.user, 'suppliers.audit_trail'))) {
        return res.status(403).json({ message: "Admin or finance access required" });
      }

      const supplierId = req.query.supplierId ? parseInt(req.query.supplierId as string) || undefined : undefined;
      const limit = Math.min(500, Math.max(1, parseInt(req.query.limit as string) || 100));
      
      const auditTrail = await storage.getSupplierAuditTrail(supplierId, limit);
      res.json(auditTrail);
    } catch (error) {
      console.error("Error fetching supplier audit trail:", error);
      res.status(500).json({ message: "Failed to fetch audit trail" });
    }
  });
  // Supplier merge preview route
  app.get('/api/suppliers/:id/merge-preview', isAuthenticated, async (req, res) => {
    try {
      if (!(await can(req.user, 'suppliers.merge'))) {
        return res.status(403).json({ message: "You don't have permission to merge suppliers" });
      }

      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }

      const preview = await storage.getMergePreview(supplierId);
      res.json(preview);
    } catch (error) {
      console.error("Error getting merge preview:", error);
      res.status(500).json({ message: "Failed to get merge preview" });
    }
  });
  // Supplier merge route
  app.post('/api/suppliers/merge', isAuthenticated, requirePermission('suppliers.merge', "You don't have permission to merge suppliers"), async (req, res) => {
    try {
      const ids = z.object({
        keepSupplierId: z.coerce.number().int().positive(),
        transferSupplierId: z.coerce.number().int().positive(),
      }).safeParse(req.body);
      if (!ids.success || ids.data.keepSupplierId === ids.data.transferSupplierId) {
        return res.status(400).json({ message: "Invalid supplier IDs for merge" });
      }
      const { keepSupplierId, transferSupplierId } = ids.data;

      // Verify both suppliers exist
      const keepSupplier = await storage.getSupplier(keepSupplierId);
      const transferSupplier = await storage.getSupplier(transferSupplierId);

      if (!keepSupplier || !transferSupplier) {
        return res.status(404).json({ message: "One or both suppliers not found" });
      }

      await storage.mergeSuppliers(keepSupplierId, transferSupplierId);
      invalidateCache('/api/suppliers');
      invalidateCache('/api/requisitions');
      invalidateCache('/api/purchase-orders');
      
      res.json({ 
        message: `Successfully merged suppliers. All data transferred from ${transferSupplier.name} to ${keepSupplier.name}.` 
      });
    } catch (error) {
      console.error("Error merging suppliers:", error);
      res.status(500).json({ message: "Failed to merge suppliers" });
    }
  });
  // Supplier export/import routes
  app.get('/api/suppliers/export', isAuthenticated, requirePermission('suppliers.import_export'), async (_req, res) => {
    try {
      const suppliers = await storage.getSuppliers();
      const csvData = suppliers.map(supplier => ({
        name: supplier.name,
        contactPerson: supplier.contactPerson || '',
        email: supplier.email || '',
        phone: supplier.phone || '',
        address: supplier.address || ''
      }));
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="suppliers.csv"');
      
      // Convert to CSV format
      const headers = ['Name', 'Contact Person', 'Email', 'Phone', 'Address'];
      const csvContent = [
        headers.join(','),
        ...csvData.map(row => [row.name, row.contactPerson, row.email, row.phone, row.address].map(csvCell).join(','))
      ].join('\n');
      
      res.send(csvContent);
    } catch (error) {
      console.error("Error exporting suppliers:", error);
      res.status(500).json({ message: "Failed to export suppliers" });
    }
  });
  app.post('/api/suppliers/import', isAuthenticated, requirePermission('suppliers.import_export'), async (req, res) => {
    try {
      const { suppliers } = req.body;
      
      if (!Array.isArray(suppliers)) {
        return res.status(400).json({ message: "Invalid import data format" });
      }
      if (suppliers.length > 1000) {
        return res.status(400).json({ message: "You can import at most 1000 suppliers at a time" });
      }
      
      const results = {
        imported: 0,
        errors: [] as string[]
      };
      
      for (const supplierData of suppliers) {
        const label = typeof supplierData?.name === 'string' ? supplierData.name : 'Unknown';
        try {
          const validatedData = supplierRequestSchema.parse(supplierData);
          const duplicate = await storage.findSupplierByEmail(validatedData.email);
          if (duplicate) {
            results.errors.push(`Supplier "${label}": email already used by "${duplicate.name}"`);
            continue;
          }
          await createSupplierWithDefaults({ ...validatedData, createdBy: req.user!.id, userId: req.user!.id });
          results.imported++;
        } catch (error) {
          if (error instanceof ZodError) {
            results.errors.push(`Supplier "${label}": ${fromZodError(error).message}`);
          } else {
            results.errors.push(`Supplier "${label}": Failed to import`);
          }
        }
      }
      
      invalidateCache('/api/suppliers');
      invalidateCache('/api/dashboard');
      res.json(results);
    } catch (error) {
      console.error("Error importing suppliers:", error);
      res.status(500).json({ message: "Failed to import suppliers" });
    }
  });
}
