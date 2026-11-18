// Security configuration and validation
export function validateSecurityEnvironment() {
  // Email settings are optional at boot: without them the app runs and emails fail clearly.
  const requiredSecrets = ['JWT_SECRET'];
  const missingEmail = ['EMAIL_USER', 'EMAIL_PASS', 'EMAIL_HOST'].filter(name => !process.env[name]);
  if (missingEmail.length > 0) {
    console.warn('WARNING: email is not configured (missing ' + missingEmail.join(', ') + '); emails will fail to send');
  }

  const missingSecrets = requiredSecrets.filter(secret => !process.env[secret]);
  
  if (missingSecrets.length > 0) {
    console.error('CRITICAL SECURITY ERROR: Missing required environment variables:', missingSecrets);
    throw new Error(`Missing critical security environment variables: ${missingSecrets.join(', ')}`);
  }

  if ((process.env.JWT_SECRET ?? '').length < 32) {
    const message = 'JWT_SECRET should be at least 32 characters long';
    if (process.env.NODE_ENV === 'production') {
      throw new Error(message);
    }
    console.error('SECURITY WARNING: ' + message);
  }

  console.log('✅ All security environment variables validated successfully');
}

const isDev = process.env.NODE_ENV !== 'production';

// Enhanced security headers middleware
export function addSecurityHeaders(req: any, res: any, next: any) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // The legacy XSS auditor is itself exploitable; CSP below is the real protection.
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (isDev) {
    // Development: permissive CSP so Replit's preview panel, bridge scripts,
    // and dev tooling all work without restriction.
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src *",
        "script-src * 'unsafe-inline' 'unsafe-eval'",
        "style-src * 'unsafe-inline'",
        "img-src * data: blob:",
        "connect-src * wss: ws:",
        "frame-ancestors *",
      ].join('; ')
    );
  } else {
    // Production: strict CSP
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https:",
        // Live updates use a WebSocket back to this same host only.
        `connect-src 'self' wss://${String(req.headers.host ?? '').replace(/[^a-zA-Z0-9.:-]/g, '')}`,
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
      ].join('; ')
    );
  }

  next();
}
