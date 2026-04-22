import { Request, Response, NextFunction } from 'express';

// NOTE: These middleware functions are no-ops retained for import compatibility.
// The original implementations logged warnings about missing x-api-signature headers
// but always called next() regardless — providing no actual protection.
// Signature-based request signing is not implemented in this application.

export function validateApiSecurity(_req: Request, _res: Response, next: NextFunction) {
  next();
}

export function encryptSensitiveResponse(_req: Request, _res: Response, next: NextFunction) {
  next();
}