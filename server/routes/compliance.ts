// Insurance documents, compliance reminders and the management calendar.
import { type Express } from "express";
import { storage } from "../storage";
import { isAuthenticated } from "../auth";
import { ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { checkAndSendExpiryReminders } from "../complianceReminders";
import { ukDateString, insuranceDocumentRequestSchema } from "./shared";
import { can, requirePermission } from "../permissions";

export function registerComplianceRoutes(app: Express) {
  // ============================================================
  // COMPLIANCE — Insurance Documents
  // ============================================================

  // GET all insurance documents (all authenticated users)
  app.get('/api/compliance/insurance', isAuthenticated, requirePermission('compliance.view'), async (_req, res) => {
    try {
      const docs = await storage.getInsuranceDocuments();
      res.json(docs);
    } catch (error) {
      console.error("Error fetching insurance documents:", error);
      res.status(500).json({ message: "Failed to fetch insurance documents" });
    }
  });
  // GET single insurance document
  app.get('/api/compliance/insurance/:id(\\d+)', isAuthenticated, requirePermission('compliance.view'), async (req, res) => {
    try {
      const doc = await storage.getInsuranceDocumentById(parseInt(req.params.id));
      if (!doc) return res.status(404).json({ message: "Document not found" });
      res.json(doc);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch document" });
    }
  });
  // POST create insurance document (compliance/admin only)
  app.post('/api/compliance/insurance', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'compliance.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      const data = insuranceDocumentRequestSchema.parse(req.body);
      const doc = await storage.createInsuranceDocument({ ...data, addedById: req.user.id });
      res.status(201).json(doc);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error creating insurance document:", error);
      res.status(500).json({ message: "Failed to create document" });
    }
  });
  // PUT update insurance document (compliance/admin only)
  app.put('/api/compliance/insurance/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'compliance.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid document ID" });
      const doc = await storage.updateInsuranceDocument(id, insuranceDocumentRequestSchema.partial().parse(req.body));
      if (!doc) return res.status(404).json({ message: "Document not found" });
      res.json(doc);
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Error updating insurance document:", error);
      res.status(500).json({ message: "Failed to update document" });
    }
  });
  // DELETE insurance document (compliance/admin only)
  app.delete('/api/compliance/insurance/:id(\\d+)', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'compliance.manage'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid document ID" });
      if (!(await storage.deleteInsuranceDocument(id))) {
        return res.status(404).json({ message: "Document not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting insurance document:", error);
      res.status(500).json({ message: "Failed to delete document" });
    }
  });
  // POST manually trigger expiry reminder emails (compliance/admin only)
  app.post('/api/compliance/send-reminders', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'compliance.send_reminders'))) {
        return res.status(403).json({ message: "Access denied" });
      }
      const result = await checkAndSendExpiryReminders();
      res.json({
        message: result.emailsSent > 0
          ? `Sent reminders to ${result.emailsSent} user(s) for ${result.docsFound} expiring document(s).`
          : "No emails were sent: nothing is expiring, today's report has already gone out, or the report is switched off in Settings.",
        emailsSent: result.emailsSent,
        docsFound: result.docsFound,
      });
    } catch (error) {
      console.error("Error sending compliance reminders:", error);
      res.status(500).json({ message: "Failed to send compliance reminders" });
    }
  });
  // ============== Management Calendar ==============

  app.get('/api/calendar/events', isAuthenticated, requirePermission('calendar.view'), async (_req, res) => {
    try {
      const [vehicles, certifications, insuranceDocs, subcontractorList] = await Promise.all([
        storage.getVehicles().catch(e => { console.error('[calendar] getVehicles failed:', e); return []; }),
        storage.getActiveEmployeeCertificationsForCalendar().catch(e => { console.error('[calendar] getActiveEmployeeCertificationsForCalendar failed:', e); return []; }),
        storage.getInsuranceDocuments().catch(e => { console.error('[calendar] getInsuranceDocuments failed:', e); return []; }),
        storage.getSubcontractors().catch(e => { console.error('[calendar] getSubcontractors failed:', e); return []; }),
      ]);


      const events: {
        id: string;
        title: string;
        date: string;
        type: string;
        category: string;
        daysUntil: number;
        link: string;
      }[] = [];

      // All dates are UK calendar dates, whatever timezone the server runs in.
      const today = ukDateString();

      // Handles both string ("YYYY-MM-DD") and Date objects (timestamp columns)
      const toDateString = (val: string | Date | null | undefined): string | null => {
        if (!val) return null;
        if (val instanceof Date) return ukDateString(val);
        return val.includes('T') ? val.split('T')[0] : val;
      };

      const daysUntil = (val: string | Date | null | undefined): number => {
        const dateStr = toDateString(val);
        if (!dateStr) return Infinity;
        return Math.round((Date.parse(`${dateStr}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / (1000 * 60 * 60 * 24));
      };

      // Fleet events — skip inactive/sold vehicles (vehicles in maintenance still need their dates tracked)
      for (const v of vehicles) {
        if (v.status === 'inactive') continue;
        if (v.motDate) events.push({ id: `mot-${v.id}`, title: `MOT — ${v.registration}`, date: toDateString(v.motDate)!, type: 'mot', category: 'fleet', daysUntil: daysUntil(v.motDate), link: '/fleet' });
        if (v.taxDate) events.push({ id: `tax-${v.id}`, title: `Road Tax — ${v.registration}`, date: toDateString(v.taxDate)!, type: 'tax', category: 'fleet', daysUntil: daysUntil(v.taxDate), link: '/fleet' });
        if (v.serviceDate) events.push({ id: `service-${v.id}`, title: `Service — ${v.registration}`, date: toDateString(v.serviceDate)!, type: 'service', category: 'fleet', daysUntil: daysUntil(v.serviceDate), link: '/fleet' });
        if (v.insuranceDate) events.push({ id: `vins-${v.id}`, title: `Vehicle Insurance — ${v.registration}`, date: toDateString(v.insuranceDate)!, type: 'vehicle_insurance', category: 'fleet', daysUntil: daysUntil(v.insuranceDate), link: '/fleet' });
      }

      // Training matrix events — only active employees (filtered at DB level)
      for (const c of certifications) {
        const name = c.employee ? `${c.employee.firstName ?? ''} ${c.employee.lastName ?? ''}`.trim() : 'Unknown';
        const certName = c.certificationType?.name ?? 'Certification';
        const dateStr = toDateString(c.expiryDate);
        if (dateStr) events.push({ id: `cert-${c.id}`, title: `${certName} — ${name}`, date: dateStr, type: 'certification', category: 'training', daysUntil: daysUntil(c.expiryDate), link: '/training-matrix' });
      }

      // Compliance events: every current policy is shown; an expired one only when
      // nothing of the same type has replaced it.
      const latestExpiryByType = new Map<string, number>();
      for (const doc of insuranceDocs) {
        latestExpiryByType.set(doc.type, Math.max(latestExpiryByType.get(doc.type) ?? -Infinity, daysUntil(doc.expiryDate)));
      }
      const currentDocs = insuranceDocs.filter(doc =>
        daysUntil(doc.expiryDate) >= 0 || daysUntil(doc.expiryDate) === latestExpiryByType.get(doc.type)
      );
      for (const doc of currentDocs) {
        const dateStr = toDateString(doc.expiryDate);
        if (dateStr) events.push({ id: `comp-${doc.id}`, title: `${doc.name} (${doc.type})`, date: dateStr, type: 'compliance', category: 'compliance', daysUntil: daysUntil(doc.expiryDate), link: '/compliance' });
      }

      // Subcontractor insurance expiry events — skip inactive subcontractors
      for (const sub of subcontractorList) {
        if (sub.status !== 'active') continue;
        if (sub.publicLiabilityExpiryDate) {
          const dateStr = toDateString(sub.publicLiabilityExpiryDate);
          if (dateStr) events.push({ id: `sub-pl-${sub.id}`, title: `Public Liability — ${sub.name}`, date: dateStr, type: 'subcontractor_insurance', category: 'compliance', daysUntil: daysUntil(sub.publicLiabilityExpiryDate), link: '/subcontractors' });
        }
        if (sub.employerLiabilityExpiryDate) {
          const dateStr = toDateString(sub.employerLiabilityExpiryDate);
          if (dateStr) events.push({ id: `sub-el-${sub.id}`, title: `Employer Liability — ${sub.name}`, date: dateStr, type: 'subcontractor_insurance', category: 'compliance', daysUntil: daysUntil(sub.employerLiabilityExpiryDate), link: '/subcontractors' });
        }
      }

      // Sort by date ascending
      events.sort((a, b) => a.daysUntil - b.daysUntil);

      res.json(events);
    } catch (error) {
      console.error('Error fetching calendar events:', error);
      res.status(500).json({ message: 'Failed to fetch calendar events' });
    }
  });
}
