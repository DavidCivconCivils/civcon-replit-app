// Supplier depots and catalogue items.
import { type Express } from "express";
import { storage, InUseError } from "../storage";
import { isAuthenticated } from "../auth";
import { insertSupplierDepotSchema } from "@shared/schema";
import { ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { supplierItemRequestSchema } from "./shared";
import { requirePermission } from "../permissions";

export function registerSupplierCatalogRoutes(app: Express) {
  
  // Supplier Depot routes
  app.get('/api/suppliers/:id/depots', isAuthenticated, requirePermission('suppliers.view'), async (req, res) => {
    try {
      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const depots = await storage.getSupplierDepots(supplierId);
      res.json(depots);
    } catch (error) {
      console.error("Error fetching supplier depots:", error);
      res.status(500).json({ message: "Failed to fetch supplier depots" });
    }
  });
  app.post('/api/suppliers/:id/depots', isAuthenticated, requirePermission('suppliers.manage_depots'), async (req, res) => {
    try {
      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const depotData = insertSupplierDepotSchema.parse({
        ...req.body,
        supplierId
      });
      
      const newDepot = await storage.createSupplierDepot(depotData);
      res.status(201).json(newDepot);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating supplier depot:", error);
      res.status(500).json({ message: "Failed to create supplier depot" });
    }
  });
  app.get('/api/supplier-depots/:id(\\d+)', isAuthenticated, requirePermission('suppliers.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid depot ID" });
      }
      
      const depot = await storage.getSupplierDepot(id);
      if (!depot) {
        return res.status(404).json({ message: "Supplier depot not found" });
      }
      
      res.json(depot);
    } catch (error) {
      console.error("Error fetching supplier depot:", error);
      res.status(500).json({ message: "Failed to fetch supplier depot" });
    }
  });
  app.put('/api/supplier-depots/:id(\\d+)', isAuthenticated, requirePermission('suppliers.manage_depots'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid depot ID" });
      }
      
      // A depot stays with its supplier.
      const { supplierId: _supplierId, ...depotData } = insertSupplierDepotSchema.partial().parse(req.body);
      const updatedDepot = await storage.updateSupplierDepot(id, depotData);
      
      if (!updatedDepot) {
        return res.status(404).json({ message: "Supplier depot not found" });
      }
      
      res.json(updatedDepot);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating supplier depot:", error);
      res.status(500).json({ message: "Failed to update supplier depot" });
    }
  });
  app.delete('/api/supplier-depots/:id(\\d+)', isAuthenticated, requirePermission('suppliers.manage_depots'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid depot ID" });
      }
      
      const success = await storage.deleteSupplierDepot(id);
      if (!success) {
        return res.status(404).json({ message: "Supplier depot not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      if (error instanceof InUseError) {
        return res.status(409).json({ message: error.message });
      }
      console.error("Error deleting supplier depot:", error);
      res.status(500).json({ message: "Failed to delete supplier depot" });
    }
  });
  
  // Supplier Items routes
  app.get('/api/suppliers/:id/items', isAuthenticated, requirePermission('suppliers.view'), async (req, res) => {
    try {
      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const items = await storage.getSupplierItems(supplierId);
      res.json(items);
    } catch (error) {
      console.error("Error fetching supplier items:", error);
      res.status(500).json({ message: "Failed to fetch supplier items" });
    }
  });
  
  app.post('/api/suppliers/:id/items', isAuthenticated, requirePermission('suppliers.manage_items'), async (req, res) => {
    try {
      const supplierId = parseInt(req.params.id);
      if (isNaN(supplierId)) {
        return res.status(400).json({ message: "Invalid supplier ID" });
      }
      
      const parsed = supplierItemRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: fromZodError(parsed.error).message });
      }
      if (!(await storage.getSupplier(supplierId))) {
        return res.status(404).json({ message: "Supplier not found" });
      }

      const newItem = await storage.createSupplierItem({ ...parsed.data, supplierId });
      
      // Broadcast catalog update to all connected clients
      if ((global as any).broadcast) {
        (global as any).broadcast({
          type: 'catalog_updated',
          action: 'created',
          itemId: newItem.id
        });
      }
      
      res.status(201).json(newItem);
    } catch (error) {
      console.error("Error creating supplier item:", error);
      res.status(500).json({ message: "Failed to create supplier item" });
    }
  });
  
  app.put('/api/supplier-items/:id(\\d+)', isAuthenticated, requirePermission('suppliers.manage_items'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid item ID" });
      }
      
      const parsed = supplierItemRequestSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: fromZodError(parsed.error).message });
      }
      const updatedItem = await storage.updateSupplierItem(id, parsed.data);
      if (!updatedItem) {
        return res.status(404).json({ message: "Supplier item not found" });
      }
      
      // Broadcast catalog update to all connected clients
      if ((global as any).broadcast) {
        (global as any).broadcast({
          type: 'catalog_updated',
          action: 'updated',
          itemId: id
        });
      }
      
      res.json(updatedItem);
    } catch (error) {
      console.error("Error updating supplier item:", error);
      res.status(500).json({ message: "Failed to update supplier item" });
    }
  });
  
  app.delete('/api/supplier-items/:id(\\d+)', isAuthenticated, requirePermission('suppliers.manage_items'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid item ID" });
      }
      
      const success = await storage.deleteSupplierItem(id);
      if (!success) {
        return res.status(404).json({ message: "Supplier item not found" });
      }
      
      // Broadcast catalog update to all connected clients
      if ((global as any).broadcast) {
        (global as any).broadcast({
          type: 'catalog_updated',
          action: 'deleted',
          itemId: id
        });
      }
      
      res.sendStatus(204);
    } catch (error) {
      console.error("Error deleting supplier item:", error);
      res.status(500).json({ message: "Failed to delete supplier item" });
    }
  });
  // Global catalog route - get paginated items from all suppliers
  app.get('/api/catalog/items', isAuthenticated, requirePermission('catalog.view'), async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 25;
      const offset = parseInt(req.query.offset as string) || 0;
      const search = req.query.search as string | undefined;

      const result = await storage.getCatalogItemsPaginated({
        limit,
        offset,
        search
      });

      res.json(result);
    } catch (error) {
      console.error("Error fetching catalog items:", error);
      res.status(500).json({ message: "Failed to fetch catalog items" });
    }
  });
}
