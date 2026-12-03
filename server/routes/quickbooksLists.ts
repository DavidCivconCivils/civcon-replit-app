// QuickBooks reference lists, coding suggestions, supplier↔vendor linking and PO retry.
import { type Express, type Response } from "express";
import { z } from "zod";
import { isAuthenticated } from "../auth";
import { requirePermission, requireAnyPermission } from "../permissions";
import { invalidateCache } from "../middleware/caching";
import { QuickBooksNotConnectedError, describeQuickBooksError, fetchQuickBooksCustomers } from "../quickbooks";
import { fetchClasses, fetchItems, fetchExpenseAccounts, fetchTaxCodes, fetchVendors, suggestCoding, suggestLineCoding, clearQuickBooksListCache, createQuickBooksVendor } from "../quickbooksLists";
import { matchVendors, suggestQbCustomers } from "../quickbooksCoding";
import { syncPurchaseOrderToQuickBooks, refreshAfterQuickBooksChange } from "../quickbooksPurchaseOrders";
import { QB_BULK_LIMIT } from "@shared/quickbooksFlag";
import { setPoReview } from "../repositories/quickbooksCatchUp";
import { listSuppliersForMatching, getSupplierForQb, setSupplierQbVendor, getProjectForQb, setProjectQbCustomer, getPoSyncContext, markPoQuickBooksSync } from "../repositories/quickbooksSync";

// Same error shape as the customers endpoint: 409 when not connected, 502 when QuickBooks failed.
function sendQuickBooksError(res: Response, error: unknown, what: string) {
  if (error instanceof QuickBooksNotConnectedError) {
    return res.status(409).json({ message: "QuickBooks is not connected", connected: false });
  }
  // Log only the extracted detail: the raw axios error carries the bearer and refresh tokens.
  const detail = describeQuickBooksError(error);
  console.error(`Error fetching QuickBooks ${what}:`, detail);
  return res.status(502).json({ message: `Failed to fetch ${what} from QuickBooks` });
}

const bulkSchema = z.object({ ids: z.array(z.number().int().positive()).min(1).max(QB_BULK_LIMIT) });

const lineSuggestionSchema = z.object({
  supplierId: z.number().int().positive().nullable(),
  projectId: z.number().int().positive().nullable(),
  lines: z.array(z.object({ key: z.string().min(1).max(100), description: z.string().max(1000) })).min(1).max(500),
});

// Whoever codes an order at an approval step needs the lists, with or without "View QuickBooks status".
const canReadCodingLists = requireAnyPermission("quickbooks.view", "requisitions.approve_financial", "requisitions.raise_po");

const linkSchema = z.object({ vendorId: z.string().min(1).max(50).nullable() });

export function registerQuickBooksListRoutes(app: Express) {
  const lists: [string, string, () => Promise<unknown>][] = [
    ["classes", "classes", fetchClasses],
    ["accounts", "accounts", fetchExpenseAccounts],
    ["items", "products and services", fetchItems],
    ["tax-codes", "VAT codes", fetchTaxCodes],
    ["vendors", "vendors", fetchVendors],
  ];
  for (const [path, label, load] of lists) {
    app.get(`/api/quickbooks/${path}`, isAuthenticated, path === "vendors" ? requirePermission("quickbooks.view") : canReadCodingLists, async (_req, res) => {
      try {
        res.json(await load());
      } catch (error) {
        sendQuickBooksError(res, error, label);
      }
    });
  }

  // Account / Class / VAT this supplier has used before, to prefill the FC's coding.
  app.get("/api/quickbooks/suggestions", isAuthenticated, requirePermission("quickbooks.view"), async (req, res) => {
    const supplierId = Number(req.query.supplierId);
    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      return res.status(400).json({ message: "supplierId is required" });
    }
    try {
      res.json(await suggestCoding(supplierId));
    } catch (error) {
      sendQuickBooksError(res, error, "suggestions");
    }
  });

  // Per-line Product/Service, Class and VAT, from what the same wording and project were coded to before.
  app.post("/api/quickbooks/suggestions/lines", isAuthenticated, canReadCodingLists, async (req, res) => {
    const parsed = lineSuggestionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid request" });
    try {
      res.json(await suggestLineCoding(parsed.data.supplierId, parsed.data.projectId, parsed.data.lines));
    } catch (error) {
      sendQuickBooksError(res, error, "suggestions");
    }
  });

  // Links every supplier that has one clear match; returns the rest for a person to review.
  app.post("/api/quickbooks/vendors/auto-match", isAuthenticated, requirePermission("quickbooks.manage"), async (_req, res) => {
    try {
      clearQuickBooksListCache(); // match against QuickBooks as it is right now
      const [suppliers, vendors] = await Promise.all([listSuppliersForMatching(), fetchVendors()]);
      const { confident, review } = matchVendors(suppliers, vendors);
      for (const m of confident) {
        await setSupplierQbVendor(m.supplierId, m.vendorId);
      }
      invalidateCache("/api/suppliers");
      const names = new Map(suppliers.map((s) => [s.id, s.name]));
      res.json({
        linked: confident.length,
        review: review.map((r) => ({ supplierId: r.supplierId, supplierName: names.get(r.supplierId) ?? "", candidates: r.candidates })),
        vendors,
      });
    } catch (error) {
      sendQuickBooksError(res, error, "vendors");
    }
  });

  // Manual link / unlink for one supplier, from Settings or from the PO step where Finance
  // notices QuickBooks does not know the supplier.
  app.put("/api/quickbooks/suppliers/:id/vendor", isAuthenticated, requireAnyPermission("quickbooks.manage", "quickbooks.push"), async (req, res) => {
    const supplierId = Number(req.params.id);
    const parsed = linkSchema.safeParse(req.body);
    if (!Number.isInteger(supplierId) || !parsed.success) {
      return res.status(400).json({ message: "Invalid supplier or vendor" });
    }
    try {
      await setSupplierQbVendor(supplierId, parsed.data.vendorId);
      invalidateCache("/api/suppliers"); // the supplier list is cached; show the new link at once
      res.json({ message: "Supplier link saved" });
    } catch (error) {
      console.error("Error linking supplier to QuickBooks vendor:", error);
      res.status(500).json({ message: "Failed to save the link" });
    }
  });

  // The supplier isn't in QuickBooks yet: create it there and link it (reuses an exact-name match).
  app.post("/api/quickbooks/suppliers/:id/create-vendor", isAuthenticated, requireAnyPermission("quickbooks.manage", "quickbooks.push"), async (req, res) => {
    const supplierId = Number(req.params.id);
    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      return res.status(400).json({ message: "Invalid supplier" });
    }
    try {
      const supplier = await getSupplierForQb(supplierId);
      if (!supplier) return res.status(404).json({ message: "Supplier not found" });
      const vendor = await createQuickBooksVendor(supplier);
      await setSupplierQbVendor(supplierId, vendor.id);
      invalidateCache("/api/suppliers");
      res.json({ message: "Supplier created in QuickBooks and linked", vendorId: vendor.id, name: vendor.name });
    } catch (error) {
      if (error instanceof QuickBooksNotConnectedError) {
        return res.status(409).json({ message: "QuickBooks is not connected", connected: false });
      }
      const detail = describeQuickBooksError(error);
      console.error("Error creating QuickBooks vendor:", detail);
      res.status(502).json({ message: `QuickBooks could not create the supplier${detail.fault ? `: ${detail.fault}` : ""}` });
    }
  });

  // Suggested QuickBooks projects for a project that isn't linked yet, plus the full list to pick from.
  app.get("/api/quickbooks/projects/:id/customer-suggestions", isAuthenticated, requirePermission("quickbooks.view"), async (req, res) => {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId <= 0) return res.status(400).json({ message: "Invalid project" });
    try {
      const project = await getProjectForQb(projectId);
      if (!project) return res.status(404).json({ message: "Project not found" });
      const customers = await fetchQuickBooksCustomers();
      customers.sort((a, b) => (a.isProject !== b.isProject ? (a.isProject ? -1 : 1) : a.fullName.localeCompare(b.fullName)));
      res.json({ suggestions: suggestQbCustomers(project, customers), customers });
    } catch (error) {
      sendQuickBooksError(res, error, "projects");
    }
  });

  // Link a project to its QuickBooks project from the approval step.
  app.put("/api/quickbooks/projects/:id/customer", isAuthenticated, requireAnyPermission("quickbooks.manage", "quickbooks.push"), async (req, res) => {
    const projectId = Number(req.params.id);
    const parsed = z.object({ customerId: z.string().min(1).max(50) }).safeParse(req.body);
    if (!Number.isInteger(projectId) || projectId <= 0 || !parsed.success) {
      return res.status(400).json({ message: "Invalid project or QuickBooks project" });
    }
    try {
      if (!(await getProjectForQb(projectId))) return res.status(404).json({ message: "Project not found" });
      const customer = (await fetchQuickBooksCustomers()).find((c) => c.id === parsed.data.customerId);
      if (!customer) return res.status(400).json({ message: "That QuickBooks project was not found" });
      await setProjectQbCustomer(projectId, customer.id, customer.fullName);
      invalidateCache("/api/projects");
      res.json({ message: "Project link saved" });
    } catch (error) {
      sendQuickBooksError(res, error, "projects");
    }
  });

  // Send several flagged POs from the attention banner, one at a time.
  app.post("/api/purchase-orders/quickbooks-sync-bulk", isAuthenticated, requirePermission("quickbooks.push"), async (req, res) => {
    const parsed = bulkSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: `Choose between 1 and ${QB_BULK_LIMIT} purchase orders` });
    const totals = { sent: 0, failed: 0, skipped: 0 };
    for (const poId of parsed.data.ids) {
      const { status } = await syncPurchaseOrderToQuickBooks(poId);
      if (status === "sent" || status === "failed") totals[status] += 1;
      else totals.skipped += 1;
    }
    res.json(totals);
  });

  // Finance has looked at a "doesn't match" / "possible duplicate" warning: clear it.
  app.post("/api/purchase-orders/:id/quickbooks-review/dismiss", isAuthenticated, requirePermission("quickbooks.push"), async (req, res) => {
    const poId = Number(req.params.id);
    if (!Number.isInteger(poId) || poId <= 0) return res.status(400).json({ message: "Invalid purchase order" });
    try {
      const ctx = await getPoSyncContext(poId);
      if (!ctx) return res.status(404).json({ message: "Purchase order not found" });
      await setPoReview(poId, null);
      refreshAfterQuickBooksChange();
      res.json({ message: "Warning cleared" });
    } catch (error) {
      console.error("Error clearing QuickBooks warning:", error);
      res.status(500).json({ message: "Failed to clear the warning" });
    }
  });

  // Finance keyed this PO into QuickBooks themselves: clear its flag.
  app.post("/api/purchase-orders/:id/quickbooks-manual", isAuthenticated, requirePermission("quickbooks.push"), async (req, res) => {
    const poId = Number(req.params.id);
    if (!Number.isInteger(poId) || poId <= 0) return res.status(400).json({ message: "Invalid purchase order" });
    try {
      const ctx = await getPoSyncContext(poId);
      if (!ctx) return res.status(404).json({ message: "Purchase order not found" });
      if (ctx.po.status !== "issued" || ctx.po.qbPoId) {
        return res.status(409).json({ message: "Only an issued purchase order that isn't in QuickBooks can be marked" });
      }
      await markPoQuickBooksSync(poId, { status: "manual" });
      refreshAfterQuickBooksChange();
      res.json({ message: "Marked as entered in QuickBooks" });
    } catch (error) {
      console.error("Error marking purchase order as entered in QuickBooks:", error);
      res.status(500).json({ message: "Failed to mark the purchase order" });
    }
  });

  // Retry (or first send) of an issued PO.
  app.post("/api/purchase-orders/:id/quickbooks-sync", isAuthenticated, requirePermission("quickbooks.push"), async (req, res) => {
    const poId = Number(req.params.id);
    if (!Number.isInteger(poId) || poId <= 0) {
      return res.status(400).json({ message: "Invalid purchase order" });
    }
    const result = await syncPurchaseOrderToQuickBooks(poId);
    res.json(result);
  });
}
