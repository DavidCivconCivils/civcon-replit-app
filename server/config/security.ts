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
  // Prevent clickjacking
  res.setHeader('X-Frame-Options', 'DENY');
  
  // Prevent MIME type sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');
  
  // Enable XSS protection
  res.setHeader('X-XSS-Protection', '1; mode=block');
  
  // Enforce HTTPS
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  
  // Content Security Policy
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'");
  
  // Referrer Policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  next();
}