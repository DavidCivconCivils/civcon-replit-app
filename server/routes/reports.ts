// Dashboard statistics and reports.
import { type Express } from "express";
import { storage } from "../storage";
import { isAuthenticated } from "../auth";
import { txDb as db } from "../dbTransaction";
import { sql } from "drizzle-orm";
import { createCacheMiddleware } from "../middleware/caching";
import { currentCompanyId } from "../companyContext";
import { ukDateString } from "./shared";
import { requirePermission } from "../permissions";

export function registerReportsRoutes(app: Express) {
  // Dashboard stats route
  app.get('/api/dashboard/stats', isAuthenticated, requirePermission('dashboard.view'), createCacheMiddleware({ maxAge: 120 }), async (req: any, res) => {
    try {
      // Calendar dates are UK dates, whatever timezone the server runs in.
      const today = ukDateString();
      const [year, month] = today.split('-').map(Number);
      const monthStart = `${today.slice(0, 7)}-01`;
      const monthEnd = `${today.slice(0, 7)}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, '0')}`;
      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      const thirtyDaysStr = ukDateString(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
      const companyId = currentCompanyId();

      const [
        countsResult,
        monthlySpendResult,
        agingReqsResult,
        expiringCertsResult,
        awaitingPOResult,
        worksTypeResult
      ] = await Promise.all([
        db.execute(sql`
          SELECT
            (SELECT COUNT(*) FROM user_companies WHERE company_id = ${companyId}) as total_users,
            (SELECT COUNT(*) FROM projects WHERE status = 'active' AND company_id = ${companyId}) as total_projects,
            (SELECT COUNT(*) FROM suppliers WHERE company_id = ${companyId}) as total_suppliers,
            (SELECT COUNT(*) FROM requisitions WHERE company_id = ${companyId}) as total_requisitions,
            (SELECT COUNT(*) FROM requisitions WHERE lower(status) = 'pending' AND company_id = ${companyId}) as pending_requisitions,
            (SELECT COUNT(*) FROM requisitions WHERE lower(status) IN ('approved', 'processed') AND company_id = ${companyId}) as approved_requisitions,
            (SELECT COUNT(*) FROM purchase_orders WHERE company_id = ${companyId}) as total_purchase_orders
        `),
        db.execute(sql`
          SELECT COALESCE(SUM(CAST(total_amount AS NUMERIC)), 0) as monthly_spend
          FROM purchase_orders
          WHERE company_id = ${companyId} AND status = 'issued' AND issue_date >= ${monthStart} AND issue_date <= ${monthEnd}
        `),
        db.execute(sql`
          SELECT r.id, r.requisition_number, r.total_amount, r.created_at,
                 p.name as project_name, s.name as supplier_name
          FROM requisitions r
          LEFT JOIN projects p ON r.project_id = p.id
          LEFT JOIN suppliers s ON r.supplier_id = s.id
          WHERE r.company_id = ${companyId} AND lower(r.status) = 'pending' AND r.created_at < ${threeDaysAgo.toISOString()}
          ORDER BY r.created_at ASC
          LIMIT 5
        `),
        db.execute(sql`
          SELECT ec.id, ec.expiry_date,
                 e.first_name as employee_first_name, e.last_name as employee_last_name,
                 ct.name as certification_name,
                 COUNT(*) OVER () as total_count
          FROM employee_certifications ec
          JOIN employees e ON ec.employee_id = e.id
          JOIN certification_types ct ON ec.certification_type_id = ct.id
          WHERE e.status = 'active'
            AND e.company_id = ${companyId}
            AND ec.expiry_date <= ${thirtyDaysStr}
            AND ec.id = (
              SELECT ec2.id FROM employee_certifications ec2
              WHERE ec2.employee_id = ec.employee_id AND ec2.certification_type_id = ec.certification_type_id
              ORDER BY ec2.expiry_date DESC, ec2.id DESC
              LIMIT 1
            )
          ORDER BY ec.expiry_date ASC
          LIMIT 5
        `),
        // Approved by the FC with the Pending PO not yet issued by Finance.
        db.execute(sql`
          SELECT r.id, r.requisition_number, r.total_amount,
                 COALESCE(r.financial_controller_approved_at, r.updated_at) as updated_at,
                 p.name as project_name, COALESCE(s.name, sc.name) as supplier_name,
                 COUNT(*) OVER () as total_count
          FROM requisitions r
          LEFT JOIN projects p ON r.project_id = p.id
          LEFT JOIN suppliers s ON r.supplier_id = s.id
          LEFT JOIN subcontractors sc ON r.subcontractor_id = sc.id
          WHERE r.company_id = ${companyId}
            AND r.status IN ('financial_controller_approved', 'approved')
            AND NOT EXISTS (SELECT 1 FROM purchase_orders po WHERE po.requisition_id = r.id AND po.status = 'issued')
          ORDER BY 4 ASC
          LIMIT 5
        `),
        db.execute(sql`
          SELECT
            COUNT(*) as total_active,
            COALESCE(SUM(CASE WHEN works_type = 'normal_works' THEN 1 ELSE 0 END), 0) as normal_works_count,
            COALESCE(SUM(CASE WHEN works_type = 'ce' THEN 1 ELSE 0 END), 0) as ce_count,
            COALESCE(SUM(CASE WHEN works_type = 'normal_works' THEN CAST(total_amount AS NUMERIC) ELSE 0 END), 0) as normal_works_amount,
            COALESCE(SUM(CASE WHEN works_type = 'ce' THEN CAST(total_amount AS NUMERIC) ELSE 0 END), 0) as ce_amount
          FROM requisitions
          WHERE company_id = ${companyId} AND lower(status) NOT IN ('cancelled', 'rejected')
        `)
      ]);

      const counts = countsResult.rows[0] as any;

      const agingRequisitions = (agingReqsResult.rows as any[]).map(r => {
        const daysAging = r.created_at ? Math.floor((Date.now() - new Date(r.created_at).getTime()) / (1000 * 60 * 60 * 24)) : 0;
        return {
          id: r.id,
          requisitionNumber: r.requisition_number,
          projectName: r.project_name || 'Unknown',
          supplierName: r.supplier_name || 'Unknown',
          totalAmount: r.total_amount,
          createdAt: r.created_at,
          daysAging
        };
      }).sort((a: any, b: any) => b.daysAging - a.daysAging);

      const expiringCertifications = (expiringCertsResult.rows as any[]).map(c => {
        const expiry = typeof c.expiry_date === 'string' ? c.expiry_date.slice(0, 10) : ukDateString(new Date(c.expiry_date));
        const daysUntilExpiry = Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / (1000 * 60 * 60 * 24));
        return {
          id: c.id,
          employeeName: `${c.employee_first_name} ${c.employee_last_name}`,
          certificationName: c.certification_name || 'Unknown',
          expiryDate: c.expiry_date,
          daysUntilExpiry,
          status: daysUntilExpiry < 0 ? 'expired' : daysUntilExpiry <= 7 ? 'critical' : daysUntilExpiry <= 14 ? 'warning' : 'upcoming'
        };
      });
      // The list is a 5-row preview of the most urgent; the badge shows the real number needing attention.
      const expiringCertificationsTotal = Number((expiringCertsResult.rows[0] as any)?.total_count ?? 0);

      const requisitionsAwaitingPO = (awaitingPOResult.rows as any[]).map(r => {
        const daysSinceApproval = r.updated_at ? Math.floor((Date.now() - new Date(r.updated_at).getTime()) / (1000 * 60 * 60 * 24)) : 0;
        return {
          id: r.id,
          requisitionNumber: r.requisition_number,
          supplierName: r.supplier_name || 'Unknown',
          projectName: r.project_name || 'Unknown',
          totalAmount: r.total_amount,
          approvedDate: r.updated_at,
          daysSinceApproval
        };
      }).sort((a: any, b: any) => b.daysSinceApproval - a.daysSinceApproval);

      // The list shows the 5 longest waiting; the badge shows how many there are.
      const requisitionsAwaitingPOTotal = Number((awaitingPOResult.rows[0] as any)?.total_count ?? 0);

      const worksTypeRow = worksTypeResult.rows[0] as any;
      const normalWorksCount = Number(worksTypeRow?.normal_works_count || 0);
      const ceCount = Number(worksTypeRow?.ce_count || 0);
      const totalActive = Number(worksTypeRow?.total_active || 0);
      const worksTypeBreakdown = {
        normalWorksCount,
        ceCount,
        naCount: totalActive - normalWorksCount - ceCount,
        normalWorksAmount: Number(worksTypeRow?.normal_works_amount || 0),
        ceAmount: Number(worksTypeRow?.ce_amount || 0),
      };

      const stats = {
        totalUsers: Number(counts.total_users),
        totalProjects: Number(counts.total_projects),
        totalSuppliers: Number(counts.total_suppliers),
        totalRequisitions: Number(counts.total_requisitions),
        pendingRequisitions: Number(counts.pending_requisitions),
        approvedRequisitions: Number(counts.approved_requisitions),
        totalPurchaseOrders: Number(counts.total_purchase_orders),
        monthlySpend: Number((monthlySpendResult.rows[0] as any).monthly_spend),
        agingRequisitions,
        expiringCertifications,
        expiringCertificationsTotal,
        requisitionsAwaitingPO,
        requisitionsAwaitingPOTotal,
        worksTypeBreakdown
      };

      res.json(stats);
    } catch (error) {
      console.error("Error fetching dashboard stats:", error);
      res.status(500).json({ message: "Failed to fetch dashboard stats" });
    }
  });
  // Dashboard top projects by spend
  app.get('/api/dashboard/top-projects', isAuthenticated, requirePermission('dashboard.view'), async (_req, res) => {
    try {
      const data = await storage.getTopProjectsBySpend(5);
      res.json(data);
    } catch (error) {
      console.error('Error fetching top projects by spend:', error);
      res.status(500).json({ message: 'Failed to fetch top projects' });
    }
  });
  // Reports routes
  app.get('/api/reports/project-expenditures', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getProjectExpenditures();
      res.json(data);
    } catch (error) {
      console.error("Error fetching project expenditures:", error);
      res.status(500).json({ message: "Failed to fetch project expenditures" });
    }
  });
  app.get('/api/reports/requisition-status', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getRequisitionsByStatus();
      res.json(data);
    } catch (error) {
      console.error("Error fetching requisition status data:", error);
      res.status(500).json({ message: "Failed to fetch requisition status data" });
    }
  });
  app.get('/api/reports/top-suppliers', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getTopSuppliers(5);
      res.json(data);
    } catch (error) {
      console.error("Error fetching top suppliers:", error);
      res.status(500).json({ message: "Failed to fetch top suppliers" });
    }
  });
  app.get('/api/reports/monthly-trend', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getMonthlyPurchaseTrend();
      res.json(data);
    } catch (error) {
      console.error("Error fetching monthly trend:", error);
      res.status(500).json({ message: "Failed to fetch monthly trend" });
    }
  });
  
  app.get('/api/reports/user-expenditures', isAuthenticated, requirePermission('reports.view'), async (_req, res) => {
    try {
      const data = await storage.getUserExpenditures();
      res.json(data);
    } catch (error) {
      console.error("Error fetching user expenditures:", error);
      res.status(500).json({ message: "Failed to fetch user expenditures" });
    }
  });
}
