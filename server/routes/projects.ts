// Projects, delivery addresses and preferred suppliers.
import { type Express } from "express";
import { storage, InUseError } from "../storage";
import { isAuthenticated } from "../auth";
import { insertProjectDeliveryAddressSchema, insertProjectPreferredSuppliersSchema } from "@shared/schema";
import { ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { isUniqueViolation } from "../dbTransaction";
import { projectRequestSchema } from "./shared";
import { can, requirePermission } from "../permissions";

export function registerProjectsRoutes(app: Express) {
  // Project routes
  app.get('/api/projects', isAuthenticated, requirePermission('projects.view'), async (_req, res) => {
    try {
      const projects = await storage.getProjects();
      res.json(projects);
    } catch (error) {
      console.error("Error fetching projects:", error);
      res.status(500).json({ message: "Failed to fetch projects" });
    }
  });
  app.get('/api/projects/:id(\\d+)', isAuthenticated, requirePermission('projects.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const project = await storage.getProject(id);
      if (!project) {
        return res.status(404).json({ message: "Project not found" });
      }
      
      res.json(project);
    } catch (error) {
      console.error("Error fetching project:", error);
      res.status(500).json({ message: "Failed to fetch project" });
    }
  });
  app.post('/api/projects', isAuthenticated, requirePermission('projects.create'), async (req: any, res) => {
    try {
      // Creates the project, its collection address and preferred-supplier links.
      const projectData = projectRequestSchema.parse(req.body);
      // Only admins and financial controllers may set a non-active status
      if (!(await can(req.user, 'projects.control_status')) && projectData.status && projectData.status !== 'active') {
        return res.status(403).json({
          message: "Only administrators and financial controllers can set a project status other than active",
        });
      }
      const project = await storage.createProject({ ...projectData, userId: req.user.id });
      res.status(201).json(project);
    } catch (error) {
      if (error instanceof ZodError) {
        console.error('Validation error:', fromZodError(error).message);
        return res.status(400).json({ message: fromZodError(error).message });
      }
      if (isUniqueViolation(error)) {
        return res.status(409).json({ message: "A project with this contract number already exists" });
      }
      console.error("Error creating project:", error);
      res.status(500).json({ message: "Failed to create project" });
    }
  });
  app.put('/api/projects/:id(\\d+)', isAuthenticated, requirePermission('projects.edit'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const projectData = projectRequestSchema.partial().parse(req.body);

      // Only admins and financial controllers can change a project's status
      if (projectData.status !== undefined && !(await can((req as any).user, 'projects.control_status'))) {
        const existing = await storage.getProject(id);
        if (!existing) {
          return res.status(404).json({ message: "Project not found" });
        }
        if (existing.status !== projectData.status) {
          return res.status(403).json({
            message: "Only administrators and financial controllers can change the project status",
          });
        }
      }
      const updatedProject = await storage.updateProject(id, projectData);
      
      if (!updatedProject) {
        return res.status(404).json({ message: "Project not found" });
      }
      
      res.json(updatedProject);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      if (isUniqueViolation(error)) {
        return res.status(409).json({ message: "A project with this contract number already exists" });
      }
      console.error("Error updating project:", error);
      res.status(500).json({ message: "Failed to update project" });
    }
  });
  app.delete('/api/projects/:id(\\d+)', isAuthenticated, requirePermission('projects.delete'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const deleted = await storage.deleteProject(id);
      
      if (!deleted) {
        return res.status(404).json({ message: "Project not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      if (error instanceof InUseError) {
        return res.status(409).json({ message: error.message });
      }
      console.error("Error deleting project:", error);
      res.status(500).json({ message: "Failed to delete project" });
    }
  });
  // Project preferred suppliers routes
  app.get('/api/projects/:id/preferred-suppliers', isAuthenticated, requirePermission('projects.view'), async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      if (!(await storage.getProject(projectId))) {
        return res.status(404).json({ message: "Project not found" });
      }
      // Suppliers added since the project was created are linked (enabled) on first view.
      await storage.syncProjectPreferredSuppliers(projectId);
      res.json(await storage.getProjectPreferredSuppliersWithDetails(projectId));
    } catch (error) {
      console.error("Error fetching project preferred suppliers:", error);
      res.status(500).json({ message: "Failed to fetch project preferred suppliers" });
    }
  });
  app.post('/api/projects/:id/preferred-suppliers', isAuthenticated, requirePermission('projects.manage_suppliers'), async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const data = insertProjectPreferredSuppliersSchema.parse({
        ...req.body,
        projectId
      });
      
      const preferredSupplier = await storage.addProjectPreferredSupplier(data);
      res.status(201).json(preferredSupplier);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error adding project preferred supplier:", error);
      res.status(500).json({ message: "Failed to add project preferred supplier" });
    }
  });
  app.put('/api/projects/preferred-suppliers/:id', isAuthenticated, requirePermission('projects.manage_suppliers'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid preferred supplier ID" });
      }
      
      const data = insertProjectPreferredSuppliersSchema.partial().parse(req.body);
      const updatedPreferredSupplier = await storage.updateProjectPreferredSupplier(id, data);
      
      if (!updatedPreferredSupplier) {
        return res.status(404).json({ message: "Preferred supplier not found" });
      }
      
      res.json(updatedPreferredSupplier);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating project preferred supplier:", error);
      res.status(500).json({ message: "Failed to update project preferred supplier" });
    }
  });
  app.delete('/api/projects/preferred-suppliers/:id', isAuthenticated, requirePermission('projects.manage_suppliers'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid preferred supplier ID" });
      }
      
      const deleted = await storage.removeProjectPreferredSupplier(id);
      
      if (!deleted) {
        return res.status(404).json({ message: "Preferred supplier not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting project preferred supplier:", error);
      res.status(500).json({ message: "Failed to delete project preferred supplier" });
    }
  });
  // Project Delivery Address routes
  app.get('/api/projects/:id/delivery-addresses', isAuthenticated, requirePermission('projects.view'), async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      console.log(`Fetching delivery addresses for project ID: ${projectId}`);
      const addresses = await storage.getProjectDeliveryAddresses(projectId);
      console.log(`Found ${addresses.length} addresses for project ${projectId}:`, addresses.map(a => ({ id: a.id, projectId: a.projectId, name: a.name })));
      res.json(addresses);
    } catch (error) {
      console.error("Error fetching project delivery addresses:", error);
      res.status(500).json({ message: "Failed to fetch project delivery addresses" });
    }
  });
  app.get('/api/projects/delivery-addresses/:id', isAuthenticated, requirePermission('projects.view'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid delivery address ID" });
      }
      
      const address = await storage.getProjectDeliveryAddress(id);
      if (!address) {
        return res.status(404).json({ message: "Delivery address not found" });
      }
      
      res.json(address);
    } catch (error) {
      console.error("Error fetching delivery address:", error);
      res.status(500).json({ message: "Failed to fetch delivery address" });
    }
  });
  app.post('/api/projects/:id/delivery-addresses', isAuthenticated, requirePermission('projects.manage_delivery'), async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ message: "Invalid project ID" });
      }
      
      const addressData = { ...req.body, projectId };
      const validatedData = insertProjectDeliveryAddressSchema.parse(addressData);
      
      const address = await storage.createProjectDeliveryAddress(validatedData);
      res.status(201).json(address);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating delivery address:", error);
      res.status(500).json({ message: "Failed to create delivery address" });
    }
  });
  app.put('/api/projects/delivery-addresses/:id', isAuthenticated, requirePermission('projects.manage_delivery'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid delivery address ID" });
      }
      
      const addressData = insertProjectDeliveryAddressSchema.partial().parse(req.body);
      const updatedAddress = await storage.updateProjectDeliveryAddress(id, addressData);
      
      if (!updatedAddress) {
        return res.status(404).json({ message: "Delivery address not found" });
      }
      
      res.json(updatedAddress);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating delivery address:", error);
      res.status(500).json({ message: "Failed to update delivery address" });
    }
  });
  app.delete('/api/projects/delivery-addresses/:id', isAuthenticated, requirePermission('projects.manage_delivery'), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid delivery address ID" });
      }
      
      const deleted = await storage.deleteProjectDeliveryAddress(id);
      
      if (!deleted) {
        return res.status(404).json({ message: "Delivery address not found" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting delivery address:", error);
      res.status(500).json({ message: "Failed to delete delivery address" });
    }
  });
}
