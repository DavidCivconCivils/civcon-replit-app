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
    const encryptionKeys = ['DATABASE_ENCRYPTION_KEY', 'API_ENCRYPTION_KEY', 'JWT_SECRET'];
    for (const key of encryptionKeys) {
        const value = process.env[key];
        if (value && value.length < 32) {
            console.error(`SECURITY WARNING: ${key} should be at least 32 characters long for security`);
        }
    }
    console.log('✅ All security environment variables validated successfully');
}
const isDev = process.env.NODE_ENV !== 'production';
// Enhanced security headers middleware
export function addSecurityHeaders(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (isDev) {
        // Development: permissive CSP so Replit's preview panel, bridge scripts,
        // and dev tooling all work without restriction.
        res.setHeader('Content-Security-Policy', [
            "default-src *",
            "script-src * 'unsafe-inline' 'unsafe-eval'",
            "style-src * 'unsafe-inline'",
            "img-src * data: blob:",
            "connect-src * wss: ws:",
            "frame-ancestors *",
        ].join('; '));
    }
    else {
        // Production: strict CSP
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        res.setHeader('Content-Security-Policy', [
            "default-src 'self'",
            "script-src 'self' 'unsafe-inline'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob: https:",
            "connect-src 'self' wss: ws:",
            "frame-ancestors 'none'",
        ].join('; '));
    }
    next();
}
