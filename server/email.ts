
import nodemailer from 'nodemailer';
import { Client } from '@azure/msal-node';
import { GraphServiceClient } from '@microsoft/msgraph-sdk';

interface EmailOptions {
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: {
    filename: string;
    content: Buffer;
  }[];
}

// Current Nodemailer implementation
let transporter: nodemailer.Transporter;

function getTransporter() {
  if (!transporter) {
    const emailUser = process.env.EMAIL_USER || 'procurement@civconcivils.co.uk';
    const emailPass = process.env.EMAIL_PASS || 'civcon.2134';
    const smtpHost = process.env.SMTP_HOST || 'smtp.office365.com';
    const smtpPort = parseInt(process.env.SMTP_PORT || '587');
    
    console.log(`Configuring email transport: ${emailUser}@${smtpHost}:${smtpPort}`);
    
    transporter = nodemailer.createTransporter({
      host: smtpHost,
      port: smtpPort,
      secure: false,
      auth: {
        user: emailUser,
        pass: emailPass
      },
      tls: {
        ciphers: 'SSLv3',
        rejectUnauthorized: false
      }
    });
    
    console.log('Email transport configured successfully');
  }
  
  return transporter;
}

// Microsoft Graph API implementation (alternative)
let graphClient: GraphServiceClient | null = null;

async function getGraphClient() {
  if (!graphClient) {
    // You would need to set these environment variables
    const clientId = process.env.AZURE_CLIENT_ID;
    const clientSecret = process.env.AZURE_CLIENT_SECRET;
    const tenantId = process.env.AZURE_TENANT_ID;
    
    if (!clientId || !clientSecret || !tenantId) {
      throw new Error('Azure credentials not configured');
    }
    
    const clientCredentials = {
      clientId,
      clientSecret,
      authority: `https://login.microsoftonline.com/${tenantId}`,
    };
    
    // Initialize Graph client with app-only authentication
    graphClient = GraphServiceClient.initWithOptions({
      authProvider: {
        getAccessToken: async () => {
          // Implement token acquisition logic here
          // This is a simplified version - you'd need proper token management
          const response = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              grant_type: 'client_credentials',
              client_id: clientId,
              client_secret: clientSecret,
              scope: 'https://graph.microsoft.com/.default'
            })
          });
          
          const data = await response.json();
          return data.access_token;
        }
      }
    });
  }
  
  return graphClient;
}

async function sendEmailWithGraph(options: EmailOptions): Promise<{success: boolean, error?: any}> {
  try {
    const client = await getGraphClient();
    
    const message = {
      subject: options.subject,
      body: {
        contentType: 'html',
        content: options.html
      },
      toRecipients: [{
        emailAddress: {
          address: options.to
        }
      }],
      ccRecipients: options.cc ? [{
        emailAddress: {
          address: options.cc
        }
      }] : [],
      attachments: options.attachments?.map(att => ({
        '@odata.type': '#microsoft.graph.fileAttachment',
        name: att.filename,
        contentBytes: att.content.toString('base64')
      })) || []
    };
    
    await client.users('procurement@civconcivils.co.uk').sendMail({
      message,
      saveToSentItems: true
    });
    
    return { success: true };
  } catch (error) {
    console.error('Error sending email with Graph API:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

// Main email function - uses Nodemailer by default, Graph API if enabled
export async function sendEmail(options: EmailOptions): Promise<{success: boolean, error?: any}> {
  // Check if Graph API is configured
  const useGraphAPI = process.env.USE_GRAPH_API === 'true';
  
  if (useGraphAPI) {
    console.log('Sending email via Microsoft Graph API');
    return await sendEmailWithGraph(options);
  } else {
    // Use existing Nodemailer implementation
    try {
      const transport = getTransporter();
      
      const mailOptions = {
        from: 'Civcon Office <procurement@civconcivils.co.uk>',
        ...options
      };
      
      console.log(`Attempting to send email to: ${options.to}, CC: ${options.cc || 'none'}, Subject: ${options.subject}`);
      
      const info = await transport.sendMail(mailOptions);
      
      console.log(`Email sent successfully - Message ID: ${info.messageId}`);
      console.log(`Email accepted by: ${info.accepted?.join(', ') || 'unknown'}`);
      if (info.rejected && info.rejected.length > 0) {
        console.log(`Email rejected by: ${info.rejected.join(', ')}`);
      }
      
      return { success: true };
    } catch (error) {
      console.error('Error sending email:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}
