// @ts-expect-error - no types for intuit-oauth
import OAuthClient from 'intuit-oauth';
import { storage } from './storage';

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

const oauthClient = new OAuthClient({
  clientId: process.env.QB_CLIENT_ID || '',
  clientSecret: process.env.QB_CLIENT_SECRET || '',
  environment: process.env.QB_ENVIRONMENT || 'sandbox', // 'sandbox' or 'production'
  redirectUri: getRedirectUri()
});

export interface QBTokens {
  access_token: string;
  refresh_token: string;
  realmId: string;
  expires_at: Date;
}

// Helper functions for OAuth flow
export function getAuthUri() {
  // Validate required environment variables
  if (!process.env.QB_CLIENT_ID || !process.env.QB_CLIENT_SECRET) {
    throw new Error('QuickBooks Client ID and Client Secret must be configured in environment variables');
  }

  console.log('QuickBooks OAuth redirect URI:', getRedirectUri());

  return oauthClient.authorizeUri({
    scope: [OAuthClient.scopes.Accounting],
    state: 'testState'
  });
}

export async function createToken(url: string) {
  try {
    console.log('=== CREATING QUICKBOOKS TOKEN ===');
    console.log('Creating QuickBooks token from URL:', url);

    const authResponse = await oauthClient.createToken(url);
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
    if (!token.access_token || !token.refresh_token || !token.realmId) {
      throw new Error('Invalid token response: missing access_token, refresh_token, or realmId');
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
    console.error('Error details:', error);
    console.error('Error message:', error instanceof Error ? error.message : String(error));
    console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
    throw error;
  }
}

// Refresh access token
export async function refreshToken() {
  try {
    const authResponse = await oauthClient.refresh();
    const token = authResponse.getToken();

    // Update tokens in database
    await storage.updateQuickBooksTokens({
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      realmId: token.realmId,
      expires_at: new Date(Date.now() + (token.expires_in * 1000))
    });

    return token;
  } catch (error) {
    console.error('Error refreshing QB token:', error);
    throw error;
  }
}