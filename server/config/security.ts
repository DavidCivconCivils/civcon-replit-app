// Security configuration and validation
export function validateSecurityEnvironment() {
  const requiredSecrets = [
    'EMAIL_USER',
    'EMAIL_PASS', 
    'EMAIL_HOST',
    'DATABASE_ENCRYPTION_KEY',
    'API_ENCRYPTION_KEY',
    'JWT_SECRET'
  ];

  const missingSecrets = requiredSecrets.filter(secret => !process.env[secret]);
  
  if (missingSecrets.length > 0) {
    console.error('CRITICAL SECURITY ERROR: Missing required environment variables:', missingSecrets);
    throw new Error(`Missing critical security environment variables: ${missingSecrets.join(', ')}`);
  }

  // Validate key lengths for encryption keys
  const encryptionKeys = ['DATABASE_ENCRYPTION_KEY', 'API_ENCRYPTION_KEY', 'JWT_SECRET'];
  for (const key of encryptionKeys) {
    const value = process.env[key];
    if (value && value.length < 32) {
      console.error(`SECURITY WARNING: ${key} should be at least 32 characters long for security`);
    }
  }

  console.log('✅ All security environment variables validated successfully');
}

// Enhanced security headers middleware
export function addSecurityHeaders(req: any, res: any, next: any) {
  // Allow Replit's preview panel to embed the app in an iframe
  // X-Frame-Options is superseded by CSP frame-ancestors below
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

  // Content Security Policy — allow Replit domains for preview/dev tooling
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://replit.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' wss: ws:",
      "frame-ancestors 'self' https://*.replit.dev https://*.worf.replit.dev https://*.replit.app https://replit.com",
    ].join('; ')
  );

  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}