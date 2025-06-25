import QuickBooks from 'node-quickbooks';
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

export class QuickBooksService {
  private qbo: any;

  constructor(tokens: QBTokens) {
    this.qbo = new QuickBooks(
      process.env.QB_CLIENT_ID || '',
      process.env.QB_CLIENT_SECRET || '',
      tokens.access_token,
      false, // no token secret needed for OAuth2
      tokens.realmId,
      process.env.QB_ENVIRONMENT === 'production', // use sandbox if not production
      true, // enable debugging
      null, // minor version
      '2.0', // oauth version
      tokens.refresh_token
    );
  }

  // Sync supplier to QuickBooks vendor
  async syncSupplierToVendor(supplier: any) {
    try {
      const vendor = {
        Name: supplier.name,
        CompanyName: supplier.name,
        BillAddr: {
          Line1: supplier.address,
        },
        PrimaryEmailAddr: {
          Address: supplier.email
        },
        PrimaryPhone: {
          FreeFormNumber: supplier.phone || ''
        },
        ContactName: supplier.contactPerson || ''
      };

      return new Promise((resolve, reject) => {
        this.qbo.createVendor(vendor, (err: any, result: any) => {
          if (err) {
            console.error('Error creating QB vendor:', err);
            reject(err);
          } else {
            resolve(result.QueryResponse?.Vendor?.[0] || result);
          }
        });
      });
    } catch (error) {
      console.error('Error syncing supplier to QB:', error);
      throw error;
    }
  }

  // Sync purchase order to QuickBooks
  async syncPurchaseOrder(purchaseOrder: any, requisition: any, supplier: any, items: any[]) {
    try {
      // First, find or create the vendor
      const vendor = await this.findOrCreateVendor(supplier);

      const qbPurchaseOrder = {
        VendorRef: {
          value: vendor.Id
        },
        DocNumber: purchaseOrder.poNumber,
        TxnDate: purchaseOrder.issueDate,
        Line: items.map((item, index) => ({
          Id: (index + 1).toString(),
          LineNum: index + 1,
          DetailType: "ItemBasedExpenseLineDetail",
          Amount: parseFloat(item.totalPrice),
          ItemBasedExpenseLineDetail: {
            ItemRef: {
              name: item.description
            },
            Qty: item.quantity,
            UnitPrice: parseFloat(item.unitPrice)
          }
        }))
      };

      return new Promise((resolve, reject) => {
        this.qbo.createPurchaseOrder(qbPurchaseOrder, (err: any, result: any) => {
          if (err) {
            console.error('Error creating QB purchase order:', err);
            reject(err);
          } else {
            resolve(result.QueryResponse?.PurchaseOrder?.[0] || result);
          }
        });
      });
    } catch (error) {
      console.error('Error syncing purchase order to QB:', error);
      throw error;
    }
  }

  // Find existing vendor or create new one
  private async findOrCreateVendor(supplier: any) {
    try {
      // Search for existing vendor
      const existingVendor = await this.searchVendor(supplier.name);
      if (existingVendor) {
        return existingVendor;
      }

      // Create new vendor if not found
      return await this.syncSupplierToVendor(supplier);
    } catch (error) {
      console.error('Error finding/creating vendor:', error);
      throw error;
    }
  }

  // Search for vendor by name
  private async searchVendor(vendorName: string) {
    return new Promise((resolve, reject) => {
      this.qbo.findVendors({ Name: vendorName }, (err: any, result: any) => {
        if (err) {
          console.error('Error searching for vendor:', err);
          reject(err);
        } else {
          const vendors = result.QueryResponse?.Vendor || [];
          resolve(vendors.length > 0 ? vendors[0] : null);
        }
      });
    });
  }

  // Get company info
  async getCompanyInfo() {
    return new Promise((resolve, reject) => {
      this.qbo.getCompanyInfo(this.qbo.realmId, (err: any, result: any) => {
        if (err) {
          console.error('Error getting company info:', err);
          reject(err);
        } else {
          resolve(result.QueryResponse?.CompanyInfo?.[0] || result);
        }
      });
    });
  }

  // Refresh access token
  async refreshToken() {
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
    } catch (error) {
      console.error('Error refreshing QB token:', error);
      throw error;
    }
  }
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
    
    const tokens: QBTokens = {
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
  } catch (error) {
    console.error('=== ERROR CREATING QB TOKEN ===');
    console.error('Error details:', error);
    console.error('Error message:', error instanceof Error ? error.message : String(error));
    console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
    throw error;
  }
}