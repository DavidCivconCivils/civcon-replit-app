import OAuthClient from 'intuit-oauth';
import * as crypto from 'crypto';
import { storage } from './storage';
import { currentCompanyId } from './companyContext';

// QuickBooks OAuth configuration
const getRedirectUri = () => {
  if (process.env.QB_REDIRECT_URI) {
    return process.env.QB_REDIRECT_URI;
  }

  // Fallback for development
  if (process.env.REPLIT_DEV_DOMAIN) {
    return `https://${process.env.REPLIT_DEV_DOMAIN}/api/quickbooks/callback`;
  }

  // This should not happen in production
  throw new Error('QB_REDIRECT_URI or REPLIT_DEV_DOMAIN must be set');
};

const createOAuthClient = () => new OAuthClient({
  clientId: process.env.QB_CLIENT_ID || '',
  clientSecret: process.env.QB_CLIENT_SECRET || '',
  environment: (process.env.QB_ENVIRONMENT || 'sandbox') as 'sandbox' | 'production',
  redirectUri: getRedirectUri()
});

// Used only to build the consent URL (holds no tokens). Created on first use, so a
// missing QuickBooks configuration only breaks QuickBooks, not the whole app's boot.
let consentClient: ReturnType<typeof createOAuthClient> | undefined;
const oauthClient = () => (consentClient ??= createOAuthClient());

// Each company connects its own QuickBooks file. The OAuth client holds the current token,
// so every company gets its own client — a shared one could send one company's request
// with another company's token when both are busy at once.
const companyClients = new Map<number, OAuthClient>();
function companyClient(): OAuthClient {
  const companyId = currentCompanyId();
  let client = companyClients.get(companyId);
  if (!client) {
    client = createOAuthClient();
    companyClients.set(companyId, client);
  }
  return client;
}

export interface QBTokens {
  access_token: string;
  refresh_token: string;
  realmId: string;
  expires_at: Date;
}

// ===== OAuth `state` =====
// Intuit redirects the browser back to /api/quickbooks/callback cross-site, so the
// session cookie (secure + sameSite=lax) is not guaranteed to arrive. The callback
// therefore cannot rely on the session; instead it trusts this signed state token,
// minted at /connect where the admin IS authenticated, and carried through Intuit.
// Stateless HMAC rather than server-side storage because Replit Autoscale can serve
// the callback from a freshly-started process with no shared in-memory state.
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // consent must be completed within 10 minutes

function getStateSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required to sign the QuickBooks OAuth state');
  }
  return secret;
}

function signState(payload: string): string {
  return crypto.createHmac('sha256', getStateSecret()).update(payload).digest('base64url');
}

// The state also carries the company being connected, since the callback has no session.
export function createOAuthState(userId: string, companyId: number): string {
  const payload = Buffer.from(JSON.stringify({
    userId,
    companyId,
    exp: Date.now() + OAUTH_STATE_TTL_MS,
    nonce: crypto.randomBytes(16).toString('hex'),
  })).toString('base64url');
  return `${payload}.${signState(payload)}`;
}

// Returns the initiating user and company, or null if the state is missing, tampered with or expired.
export function verifyOAuthState(state: unknown): { userId: string; companyId: number } | null {
  if (typeof state !== 'string') return null;

  const [payload, signature] = state.split('.');
  if (!payload || !signature) return null;

  const expected = Buffer.from(signState(payload));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof decoded.userId !== 'string' || typeof decoded.exp !== 'number') return null;
    if (!Number.isInteger(decoded.companyId) || decoded.companyId <= 0) return null;
    if (Date.now() > decoded.exp) return null;
    return { userId: decoded.userId, companyId: decoded.companyId };
  } catch {
    return null;
  }
}

// Helper functions for OAuth flow
export function getAuthUri(state: string) {
  // Validate required environment variables
  if (!process.env.QB_CLIENT_ID || !process.env.QB_CLIENT_SECRET) {
    throw new Error('QuickBooks Client ID and Client Secret must be configured in environment variables');
  }

  console.log('QuickBooks OAuth redirect URI:', getRedirectUri());

  return oauthClient().authorizeUri({
    scope: [OAuthClient.scopes.Accounting],
    state
  });
}

export async function createToken(url: string) {
  try {
    console.log('=== CREATING QUICKBOOKS TOKEN ===');
    // The callback URL carries the one-time auth code, so it is never logged.

    const authResponse = await companyClient().createToken(url);
    const token = authResponse.getToken();
    // intuit-oauth sets realmId on the token object (this.getToken().realmId), not on
    // the AuthResponse itself — authResponse.realmId is always undefined. See
    // node_modules/intuit-oauth/src/OAuthClient.js createToken().
    console.log('OAuth response received:', {
      realmId: token?.realmId,
      hasToken: !!token,
      tokenType: token?.token_type
    });

    // Validate token data
    if (!token.access_token || !token.refresh_token || !token.realmId || !token.expires_in) {
      throw new Error('Invalid token response: missing access_token, refresh_token, realmId, or expires_in');
    }

    const tokens: QBTokens = {
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      realmId: token.realmId,
      expires_at: new Date(Date.now() + (token.expires_in * 1000))
    };

    console.log('Prepared tokens for saving:', {
      realmId: tokens.realmId,
      expiresAt: tokens.expires_at,
      hasAccessToken: !!tokens.access_token,
      hasRefreshToken: !!tokens.refresh_token,
      expiresIn: token.expires_in
    });

    // Save tokens to database
    console.log('Calling storage.saveQuickBooksTokens...');
    const result = await storage.saveQuickBooksTokens(tokens);
    console.log('Storage result:', result ? `Saved ${result.length} records` : 'No result returned');

    return tokens;
  } catch (error) {
    console.error('=== ERROR CREATING QB TOKEN ===');
    // Only the extracted detail: the raw axios error carries bearer and refresh tokens.
    console.error('Error details:', describeQuickBooksError(error));
    throw error;
  }
}

// Refresh access token
export async function refreshToken() {
  try {
    // Not client.refresh(): it checks the refresh token's local expiry, which is always
    // 0 for a token hydrated from the DB (we don't store x_refresh_token_expires_in), so
    // it would throw "Refresh token is invalid" before ever calling Intuit. Intuit is the
    // authority on whether the refresh token is still valid.
    const client = companyClient();
    const authResponse = await client.refreshUsingToken(client.getToken().refresh_token);
    const token = authResponse.getToken();

    if (!token.access_token || !token.refresh_token || !token.realmId || !token.expires_in) {
      throw new Error('Invalid refresh response: missing access_token, refresh_token, realmId, or expires_in');
    }

    // Update tokens in database
    await storage.updateQuickBooksTokens({
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      realmId: token.realmId,
      expires_at: new Date(Date.now() + (token.expires_in * 1000))
    });

    return token;
  } catch (error) {
    // Never log the raw error: its authResponse carries the stored tokens.
    console.error('Error refreshing QB token:', describeQuickBooksError(error));
    throw error;
  }
}

// ===== Reading data out of QuickBooks =====
const QB_MINOR_VERSION = '75';

export class QuickBooksNotConnectedError extends Error {
  constructor() {
    super('QuickBooks is not connected');
    this.name = 'QuickBooksNotConnectedError';
  }
}

function getApiBaseUrl(): string {
  return (process.env.QB_ENVIRONMENT || 'sandbox') === 'production'
    ? 'https://quickbooks.api.intuit.com'
    : 'https://sandbox-quickbooks.api.intuit.com';
}

// Calls the QuickBooks accounting API for the current company, refreshing the access
// token first if it is close to expiry. `path` is relative to the company, e.g. "purchaseorder".
export async function qbRequest(
  method: 'GET' | 'POST',
  path: string,
  options: { query?: Record<string, string>; body?: unknown } = {},
): Promise<any> {
  const status = await ensureQuickBooksTokenFresh();
  if (!status.connected) {
    throw new QuickBooksNotConnectedError();
  }

  const stored = await storage.getQuickBooksTokens();
  if (!stored) {
    throw new QuickBooksNotConnectedError();
  }

  const params = new URLSearchParams({ ...options.query, minorversion: QB_MINOR_VERSION });
  const url = `${getApiBaseUrl()}/v3/company/${stored.realmId}/${path}?${params.toString()}`;

  // NOTE: makeApiCall spreads the AuthResponse, so prototype helpers like getJson()
  // are not available on the result — the parsed body is the `json` own-property.
  const response: any = await companyClient().makeApiCall({
    url,
    method,
    ...(options.body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options.body),
    }),
  });
  return response?.json ?? null;
}

// QBO string literals escape a single quote with a backslash.
export const qbString = (value: string) => value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

// Runs a QBO SQL query.
export function runQuery(query: string): Promise<any> {
  return qbRequest('GET', 'query', { query: { query } });
}

// Pages through every row of an entity (QBO caps one query at 1000 rows). `where` is
// an optional QBO WHERE clause body, e.g. "Active = true".
export async function queryAll<T = any>(entity: string, where?: string, cap = 5000): Promise<T[]> {
  const pageSize = 500;
  const rows: T[] = [];
  for (let start = 1; ; start += pageSize) {
    const data = await runQuery(
      `SELECT * FROM ${entity}${where ? ` WHERE ${where}` : ''} STARTPOSITION ${start} MAXRESULTS ${pageSize}`,
    );
    const batch: T[] = data?.QueryResponse?.[entity] ?? [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    if (rows.length >= cap) {
      console.warn(`QuickBooks ${entity} list truncated at ${cap} records`);
      break;
    }
  }
  return rows;
}

// intuit-oauth throws a bare "Response has an Error" and hides Intuit's actual
// fault on error.authResponse — pull it out so failures are diagnosable.
export function describeQuickBooksError(error: any): {
  status?: number;
  intuitTid?: string;
  fault?: string;
  hint?: string;
  message: string;
} {
  // axios rejects before intuit-oauth populates authResponse.body, so the fault
  // payload lives on error.response.data — fall back to authResponse for the
  // cases where the library did get to parse it.
  const status = error?.response?.status ?? error?.authResponse?.response?.status;
  const intuitTid = error?.response?.headers?.intuit_tid || error?.intuit_tid || undefined;
  const raw = error?.response?.data || error?.authResponse?.body;

  let fault: string | undefined;
  if (raw) {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      // Intuit uses both `Fault.Error` and, via their gateway, lowercase `fault.error`
      const errors = parsed?.Fault?.Error ?? parsed?.fault?.error ?? parsed?.fault?.Error;
      if (Array.isArray(errors)) {
        fault = errors
          .map((e: any) =>
            [e.code ?? e.Code, e.Message ?? e.message, e.Detail ?? e.detail]
              .filter(Boolean)
              .join(': ')
          )
          .join(' | ');
      } else {
        fault = JSON.stringify(parsed?.Fault ?? parsed?.fault ?? parsed).slice(0, 500);
      }
    } catch {
      fault = typeof raw === 'string' ? raw.slice(0, 500) : undefined;
    }
  }

  // errorCode 003100 (ApplicationAuthorizationFailed) means these app keys are not
  // valid for this company on this API host. In practice that is almost always
  // QB_ENVIRONMENT pointing at the wrong environment for the connected realm —
  // the OAuth token endpoint is shared between sandbox and production, so the
  // connection appears to succeed and only API calls fail.
  let hint: string | undefined;
  if (fault && /003100|ApplicationAuthorizationFailed/i.test(fault)) {
    const env = process.env.QB_ENVIRONMENT || 'sandbox';
    hint =
      `QuickBooks rejected these credentials for this company on the '${env}' API. ` +
      `The connected company most likely belongs to the other environment — ` +
      `check that QB_ENVIRONMENT matches the company that was authorised.`;
  }

  return {
    status,
    intuitTid,
    fault,
    hint,
    message: error instanceof Error ? error.message : String(error),
  };
}

// `invalid_grant` means Intuit no longer accepts the stored refresh token (revoked,
// disconnected in QuickBooks, or expired), so only an admin reconnecting can fix it.
// Other failures (network, 5xx, bad app keys) are not cured by reconnecting.
export function isQuickBooksReauthError(error: unknown): boolean {
  const { fault, message } = describeQuickBooksError(error);
  return /invalid_grant/i.test(`${fault ?? ''} ${message}`);
}

export interface QuickBooksCustomer {
  id: string;
  /** The project/customer's own name, e.g. "Site 42" */
  name: string;
  /** Includes the parent for sub-customers, e.g. "Acme Ltd:Site 42" */
  fullName: string;
  parentName: string | null;
  /** QuickBooks Projects are Customer records flagged IsProject */
  isProject: boolean;
}

// QuickBooks Projects are modelled as Customer records with IsProject = true, so a
// single Customer query returns both. Both are returned (tagged) because a company
// that doesn't use the Projects feature would otherwise get an empty picker.
export async function fetchQuickBooksCustomers(): Promise<QuickBooksCustomer[]> {
  const collected = await queryAll('Customer');

  return collected.map((c) => ({
    id: String(c.Id),
    name: c.DisplayName ?? c.FullyQualifiedName ?? '',
    fullName: c.FullyQualifiedName ?? c.DisplayName ?? '',
    parentName: c.ParentRef?.name ?? null,
    isProject: c.IsProject === true,
  }));
}

// Keep the connection alive indefinitely. Intended to be called from a
// periodic external cron trigger (see /api/internal/cron/quickbooks-refresh),
// not an in-process timer — matches the rest of this app's "no standing
// poller" pattern so Replit Autoscale can still idle the container.
//
// QuickBooks access tokens expire hourly; refresh tokens are valid 100 days
// but get a fresh 100-day window every time they're used to refresh. Calling
// this on any reasonably regular cadence (hourly to daily) keeps the
// connection alive forever without ever prompting the admin to reconnect.
//
// Hydrates the OAuth client from the DB on every call rather than relying on
// in-memory state, because Replit Autoscale can spin up a fresh process for
// any given request/cron tick.
export async function ensureQuickBooksTokenFresh(): Promise<
  { connected: false } | { connected: true; refreshed: boolean }
> {
  const stored = await storage.getQuickBooksTokens();
  if (!stored) {
    return { connected: false };
  }

  companyClient().setToken({
    access_token: stored.accessToken,
    refresh_token: stored.refreshToken,
    realmId: stored.realmId,
    token_type: 'bearer',
  });

  // Access tokens live ~1 hour. The 45-minute cron leaves ~15 min on the token at each
  // tick, so a 20-minute buffer makes every tick renew it (the token never lapses).
  // A buffer of an hour or more would refresh on every
  // single call — burning a refresh-token rotation each time and risking races
  // between concurrent callers. Refresh only when the access token is nearly spent;
  // a regularly-scheduled cron tick will always land inside this window anyway, so
  // the 100-day refresh token still gets renewed and the connection stays alive.
  const REFRESH_BUFFER_MS = 20 * 60 * 1000;
  const expiresAt = new Date(stored.expiresAt).getTime();
  if (expiresAt - Date.now() > REFRESH_BUFFER_MS) {
    return { connected: true, refreshed: false };
  }

  await refreshToken();
  return { connected: true, refreshed: true };
}