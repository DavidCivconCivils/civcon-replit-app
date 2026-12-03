// QuickBooks Online: OAuth connect/callback, connection status, customer list, disconnect.
import { type Express } from "express";
import { storage } from "../storage";
import { isAuthenticated } from "../auth";
import { can, requirePermission } from "../permissions";
import { getAuthUri as getQuickBooksAuthUri, createToken as createQuickBooksToken, ensureQuickBooksTokenFresh, createOAuthState as createQuickBooksOAuthState, verifyOAuthState as verifyQuickBooksOAuthState, fetchQuickBooksCustomers, QuickBooksNotConnectedError, describeQuickBooksError, isQuickBooksReauthError } from "../quickbooks";
import { clearQuickBooksListCache } from "../quickbooksLists";
import { getUserCompanySummaries } from "../companies";
import { currentCompanyId, runWithCompany } from "../companyContext";
import { afterQuickBooksConnected, runQuickBooksCatchUp, isCatchUpRunning } from "../quickbooksCatchUp";
import { getCompanyQbState } from "../repositories/quickbooksCatchUp";

export function registerQuickBooksRoutes(app: Express) {
  // ===== QuickBooks OAuth =====
  // Start the OAuth flow — redirects the admin to Intuit's consent screen.
  app.get('/api/quickbooks/connect', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'quickbooks.manage'))) {
      return res.status(403).json({ message: "Only admins can connect QuickBooks" });
    }
    try {
      // The signed state carries this admin's authorisation through Intuit and back
      // to the callback, which cannot see the session cookie (see below).
      const authUri = getQuickBooksAuthUri(createQuickBooksOAuthState(req.user.id, currentCompanyId()));
      res.redirect(authUri);
    } catch (error) {
      console.error('Error starting QuickBooks OAuth:', error);
      res.status(500).json({ message: 'Failed to start QuickBooks connection' });
    }
  });

  // OAuth callback — Intuit redirects here (QB_REDIRECT_URI) with the auth code.
  //
  // Deliberately NOT behind isAuthenticated: this is a cross-site top-level redirect
  // from Intuit, so the session cookie (secure + sameSite=lax) may not be sent and the
  // admin would get a 401 instead of a completed connection. Authorisation comes from
  // the HMAC-signed `state` minted at /connect, re-checked against the user's current
  // role below.
  app.get('/api/quickbooks/callback', async (req, res) => {
    try {
      const verified = verifyQuickBooksOAuthState(req.query.state);
      if (!verified) {
        console.warn('QuickBooks callback rejected: missing, tampered or expired state');
        return res.redirect('/settings?quickbooks=error');
      }

      // Re-check the role at callback time — the state only proves who started the flow.
      const initiator = await storage.getUser(verified.userId);
      if (!initiator || !(await can(initiator, 'quickbooks.manage'))) {
        console.warn('QuickBooks callback rejected: initiator is no longer an admin');
        return res.redirect('/settings?quickbooks=error');
      }

      // ...and that they can still work in the company being connected.
      const initiatorCompanies = await getUserCompanySummaries(initiator.id);
      if (!initiatorCompanies.some(c => c.id === verified.companyId)) {
        console.warn('QuickBooks callback rejected: initiator no longer has access to the company');
        return res.redirect('/settings?quickbooks=error');
      }

      // intuit-oauth expects the full callback URL (query string included)
      const fullUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
      await runWithCompany(verified.companyId, () => createQuickBooksToken(fullUrl));
      clearQuickBooksListCache(verified.companyId); // a different QuickBooks file may now be linked
      // Look for POs that were entered by hand while disconnected, and send the rest (background).
      afterQuickBooksConnected(verified.companyId).catch((e) => console.error('QuickBooks catch-up could not start:', e));
      // Send the admin back into the app with a success flag
      res.redirect('/settings?quickbooks=connected');
    } catch (error) {
      console.error('Error completing QuickBooks OAuth:', error);
      res.redirect('/settings?quickbooks=error');
    }
  });

  // Connection status — does a valid token exist?
  app.get('/api/quickbooks/status', isAuthenticated, async (req: any, res) => {
    // Approvers and PO raisers need this too: it decides whether their dialog shows the coding.
    const allowed = (await can(req.user, 'quickbooks.view'))
      || (await can(req.user, 'requisitions.approve_financial'))
      || (await can(req.user, 'requisitions.raise_po'));
    if (!allowed) {
      return res.status(403).json({ message: "Access denied" });
    }
    try {
      // Opportunistic self-heal: if the token is due for refresh and the
      // scheduled cron happened to be missed, refresh it right here so the
      // page never shows a stale/expired connection to admin or finance.
      let needsReconnect = false;
      try {
        await ensureQuickBooksTokenFresh();
      } catch (refreshErr) {
        needsReconnect = isQuickBooksReauthError(refreshErr);
        console.error('QuickBooks opportunistic refresh failed (will still report current status):', describeQuickBooksError(refreshErr));
      }

      const tokens = await storage.getQuickBooksTokens();
      if (!tokens) {
        return res.json({ connected: false });
      }
      res.json({
        connected: true,
        realmId: tokens.realmId,
        environment: process.env.QB_ENVIRONMENT || 'sandbox',
        expiresAt: tokens.expiresAt,
        expired: tokens.expiresAt ? new Date(tokens.expiresAt) < new Date() : true,
        updatedAt: tokens.updatedAt,
        needsReconnect,
      });
    } catch (error) {
      console.error('Error fetching QuickBooks status:', error);
      res.status(500).json({ message: 'Failed to fetch QuickBooks status' });
    }
  });

  // The last "check QuickBooks" result, and whether one is running now.
  app.get('/api/quickbooks/catch-up', isAuthenticated, requirePermission('quickbooks.view'), async (_req, res) => {
    try {
      const { lastCheck } = await getCompanyQbState();
      res.json({ running: isCatchUpRunning(currentCompanyId()), last: lastCheck, connected: !!(await storage.getQuickBooksTokens()) });
    } catch (error) {
      console.error('Error reading QuickBooks check status:', error);
      res.status(500).json({ message: 'Failed to read the QuickBooks check' });
    }
  });

  // Check which unsent POs are already in QuickBooks, link them and send the rest (background).
  app.post('/api/quickbooks/catch-up', isAuthenticated, requirePermission('quickbooks.push'), async (_req, res) => {
    if (!(await storage.getQuickBooksTokens())) {
      return res.status(409).json({ message: "QuickBooks is not connected", connected: false });
    }
    if (!isCatchUpRunning(currentCompanyId())) {
      void runQuickBooksCatchUp();
    }
    res.status(202).json({ running: true });
  });

  // QuickBooks projects/customers, for picking a project's QB Project Ref.
  // Any authenticated user, because anyone who can edit a project needs the list —
  // it exposes only project/customer names, no financial data.
  app.get('/api/quickbooks/customers', isAuthenticated, requirePermission('quickbooks.view'), async (_req, res) => {
    try {
      const customers = await fetchQuickBooksCustomers();
      // Projects first, then plain customers; alphabetical within each group.
      customers.sort((a, b) => {
        if (a.isProject !== b.isProject) return a.isProject ? -1 : 1;
        return a.fullName.localeCompare(b.fullName);
      });
      res.json(customers);
    } catch (error) {
      if (error instanceof QuickBooksNotConnectedError) {
        return res.status(409).json({ message: 'QuickBooks is not connected', connected: false });
      }
      // Log only the extracted detail — the raw axios error carries the bearer and
      // refresh tokens in its config/headers and must never reach the logs.
      const detail = describeQuickBooksError(error);
      console.error('Error fetching QuickBooks customers:', detail);
      res.status(502).json({ message: 'Failed to fetch projects from QuickBooks' });
    }
  });

  // Disconnect — remove the stored connection.
  app.delete('/api/quickbooks/disconnect', isAuthenticated, async (req: any, res) => {
    if (!(await can(req.user, 'quickbooks.manage'))) {
      return res.status(403).json({ message: "Only admins can disconnect QuickBooks" });
    }
    try {
      await storage.clearQuickBooksTokens();
      clearQuickBooksListCache();
      res.json({ message: 'QuickBooks disconnected' });
    } catch (error) {
      console.error('Error disconnecting QuickBooks:', error);
      res.status(500).json({ message: 'Failed to disconnect QuickBooks' });
    }
  });

  // Intuit "Disconnect URL" — the browser is redirected here (no session context
  // guaranteed) when a user disconnects the app from inside QuickBooks itself.
  // The session cookie is sameSite=lax, so a link on another site could trigger this
  // GET for a signed-in user. Tokens are therefore only cleared when the session user
  // may manage QuickBooks; anyone else is just redirected. If Intuit has revoked the
  // connection, the status check reports it as expired.
  app.get('/api/quickbooks/disconnect-callback', async (req: any, res) => {
    try {
      if (req.isAuthenticated?.() && (await can(req.user, 'quickbooks.manage'))) {
        await storage.clearQuickBooksTokens();
        clearQuickBooksListCache();
      }
    } catch (error) {
      console.error('Error handling QuickBooks disconnect callback:', error);
    }
    res.redirect('/settings?quickbooks=disconnected');
  });
}
