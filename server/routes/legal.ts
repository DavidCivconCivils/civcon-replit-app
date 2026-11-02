// Public EULA and Privacy Policy pages (linked from the Intuit app listing).
import { type Express } from "express";

export function registerLegalRoutes(app: Express) {
  const legalPageStyles = `
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; max-width: 760px; margin: 0 auto; padding: 40px 24px; color: #1f2937; line-height: 1.6; }
      h1 { font-size: 1.75rem; margin-bottom: 0.25rem; }
      h2 { font-size: 1.2rem; margin-top: 2rem; }
      .updated { color: #6b7280; font-size: 0.875rem; margin-bottom: 2rem; }
      a { color: #2563eb; }
    </style>`;

  app.get('/legal/eula', (_req, res) => {
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>End-User License Agreement — Civcon Office</title>${legalPageStyles}</head><body>
      <h1>End-User License Agreement</h1>
      <p class="updated">Last updated: 21 July 2026</p>
      <p>This End-User License Agreement ("Agreement") governs use of Civcon Office (the "App"), an internal procurement and project management application operated by Civcon Civils Ltd ("Civcon", "we", "us") for its employees, contractors, and authorised suppliers ("Users").</p>
      <h2>1. Access</h2>
      <p>Access to the App is granted solely to individuals authorised by Civcon. Accounts are personal and must not be shared. Civcon may suspend or revoke access at any time.</p>
      <h2>2. Permitted use</h2>
      <p>The App may be used only for legitimate Civcon business purposes, including creating and approving requisitions, purchase orders, supplier and project records, and related accounting integrations (including QuickBooks Online).</p>
      <h2>3. Data</h2>
      <p>Users must enter accurate information and must not upload unlawful, infringing, or confidential third-party data without authorisation. See our <a href="/legal/privacy">Privacy Policy</a> for how data is handled.</p>
      <h2>4. Integrations</h2>
      <p>Where the App connects to third-party services such as QuickBooks Online, use of those services remains subject to the relevant third party's own terms in addition to this Agreement.</p>
      <h2>5. No warranty</h2>
      <p>The App is provided "as is" for internal business use without warranty of any kind, to the maximum extent permitted by law.</p>
      <h2>6. Contact</h2>
      <p>Questions about this Agreement can be sent to <a href="mailto:procurement@civconcivils.co.uk">procurement@civconcivils.co.uk</a>.</p>
    </body></html>`);
  });

  app.get('/legal/privacy', (_req, res) => {
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Privacy Policy — Civcon Office</title>${legalPageStyles}</head><body>
      <h1>Privacy Policy</h1>
      <p class="updated">Last updated: 21 July 2026</p>
      <p>This Privacy Policy explains how Civcon Office (the "App"), operated by Civcon Civils Ltd ("Civcon", "we", "us"), collects and uses information. The App is an internal system used by Civcon staff and authorised suppliers — it is not offered to the general public.</p>
      <h2>1. Information we collect</h2>
      <p>Account details (name, work email, role), records you create in the App (projects, suppliers, requisitions, purchase orders, subcontractor and compliance records), and technical data such as login timestamps and audit logs.</p>
      <h2>2. Accounting integration</h2>
      <p>Where an administrator connects the App to QuickBooks Online, the App exchanges OAuth tokens with Intuit and may synchronise procurement and supplier records with the connected QuickBooks company, strictly for Civcon's own accounting purposes. Only the OAuth access/refresh tokens and the resulting business records are shared — Intuit account credentials are never seen or stored by the App.</p>
      <h2>3. How we use information</h2>
      <p>To operate procurement workflows, approvals, supplier and compliance management, email notifications, and financial/accounting reconciliation.</p>
      <h2>4. Storage and security</h2>
      <p>Data is stored in a managed PostgreSQL database with access restricted to authorised Civcon personnel. OAuth tokens are stored server-side and are never exposed to the browser.</p>
      <h2>5. Retention</h2>
      <p>Data is retained for as long as needed for Civcon's business, compliance, and accounting record-keeping obligations.</p>
      <h2>6. Your rights</h2>
      <p>Civcon employees and contractors with questions about their data, or requests to access or correct it, should contact <a href="mailto:procurement@civconcivils.co.uk">procurement@civconcivils.co.uk</a>.</p>
      <h2>7. Contact</h2>
      <p><a href="mailto:procurement@civconcivils.co.uk">procurement@civconcivils.co.uk</a></p>
    </body></html>`);
  });
}
