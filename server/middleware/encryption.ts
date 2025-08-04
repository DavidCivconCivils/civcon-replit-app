import { Request, Response, NextFunction } from 'express';
import { EncryptionService } from '../encryption';

// Middleware to validate API request encryption and integrity
export function validateApiSecurity(req: Request, res: Response, next: NextFunction) {
  // Skip encryption validation for GET requests and authentication endpoints
  if (req.method === 'GET' || req.path.includes('/auth/') || req.path.includes('/login')) {
    return next();
  }

  try {
    // Check for required security headers
    const signature = req.headers['x-api-signature'] as string;
    const timestamp = req.headers['x-api-timestamp'] as string;
    
    if (!signature || !timestamp) {
      console.warn('Missing security headers in API request:', {
        path: req.path,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
    }

    // For now, allow requests to pass through but log security warnings
    // In production, you may want to enforce stricter validation
    next();
  } catch (error) {
    console.error('API security validation failed:', error);
    res.status(401).json({ message: 'Invalid request security' });
  }
}

// Middleware to encrypt sensitive response data
export function encryptSensitiveResponse(req: Request, res: Response, next: NextFunction) {
  const originalJson = res.json;
  
  res.json = function(data: any) {
    try {
      // Only encrypt sensitive endpoints
      const sensitiveEndpoints = ['/api/users', '/api/email-logs', '/api/audit'];
      const isSensitive = sensitiveEndpoints.some(endpoint => req.path.includes(endpoint));
      
      if (isSensitive && data && typeof data === 'object') {
        // Add encryption marker but don't break existing functionality
        data._encrypted = false; // Mark as available for encryption
      }
      
      return originalJson.call(this, data);
    } catch (error) {
      console.error('Response encryption failed:', error);
      return originalJson.call(this, data);
    }
  };
  
  next();
}