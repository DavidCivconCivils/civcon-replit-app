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
export async function createToken(url) {
    try {
        console.log('=== CREATING QUICKBOOKS TOKEN ===');
        console.log('Creating QuickBooks token from URL:', url);
        const authResponse = await oauthClient.createToken(url);
        console.log('OAuth response received:', {
            realmId: authResponse.realmId,
            hasToken: !!authResponse.getToken(),
            tokenType: authResponse.getToken()?.token_type
        });
        const token = authResponse.getToken();
        // Validate token data
        if (!token.access_token || !token.refresh_token || !authResponse.realmId) {
            throw new Error('Invalid token response: missing access_token, refresh_token, or realmId');
        }
        const tokens = {
            access_token: token.access_token,
            refresh_token: token.refresh_token,
            realmId: authResponse.realmId,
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
    }
    catch (error) {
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
        // Update tokens in database
        await storage.updateQuickBooksTokens({
            access_token: authResponse.getToken().access_token,
            refresh_token: authResponse.getToken().refresh_token,
            realmId: authResponse.realmId,
            expires_at: new Date(Date.now() + (authResponse.getToken().expires_in * 1000))
        });
        return authResponse.getToken();
    }
    catch (error) {
        console.error('Error refreshing QB token:', error);
        throw error;
    }
}
