import { db } from './db';
import { errorLogs } from '@shared/schema';
import type { Request, Response, NextFunction } from 'express';
import { maybeCompanyId } from './companyContext';

// Keys whose values never belong in a log: credentials, session tokens, card data.
const SENSITIVE_KEY = /pass(word)?|secret|token|authorization|cookie|session|api[-_]?key|otp|pin$/i;

// Deep copy with sensitive values replaced, bounded in depth and size.
export function redact(value: unknown, depth = 0): unknown {
  if (value == null || typeof value !== 'object') {
    return typeof value === 'string' && value.length > 2000 ? `${value.slice(0, 2000)}…` : value;
  }
  if (depth > 5) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0, 50).map(v => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEY.test(key) ? '[redacted]' : redact(v, depth + 1);
  }
  return out;
}

interface ErrorDetails {
  endpoint?: string;
  method?: string;
  statusCode?: number;
  requestBody?: any;
  queryParams?: any;
  headers?: any;
  userAgent?: string;
  ip?: string;
}

export class ErrorLogger {
  static async logError(
    error: Error | string,
    userId?: string,
    userEmail?: string,
    url?: string,
    details?: ErrorDetails
  ) {
    try {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : null;
      
      const logData = {
        userId: userId || null,
        userEmail: userEmail || null,
        errorType: details?.statusCode ? `HTTP_${details.statusCode}` : 'APPLICATION_ERROR',
        errorMessage,
        errorStack,
        errorDetails: JSON.stringify(redact({
          ...details,
          timestamp: new Date().toISOString(),
        })),
        companyId: maybeCompanyId() ?? null,
        url: url || null,
        userAgent: details?.userAgent || null,
        timestamp: new Date(),
      };

      await db.insert(errorLogs).values(logData);
      
      // Also log to console for immediate visibility
      console.error(`[ERROR LOG] ${errorMessage}`, {
        userId,
        statusCode: details?.statusCode,
        endpoint: details?.endpoint,
      });
    } catch (logError) {
      // Don't let logging errors break the application
      console.error('Failed to log error to database:', logError);
      console.error('Original error:', error);
    }
  }

  static async logDatabaseError(
    operation: string,
    error: Error,
    userId?: string,
    userEmail?: string,
    queryDetails?: any
  ) {
    const details: ErrorDetails = {
      endpoint: `DATABASE_${operation}`,
      method: 'DATABASE',
      statusCode: 500,
      requestBody: queryDetails,
    };

    await this.logError(error, userId, userEmail, `database://${operation}`, details);
  }

  // Middleware to automatically log HTTP errors
  static errorMiddleware() {
    return (error: any, req: Request, res: Response, next: NextFunction) => {
      const statusCode = error.statusCode || error.status || 500;
      const user = (req as any).user;
      
      const details: ErrorDetails = {
        endpoint: req.path,
        method: req.method,
        statusCode,
        requestBody: req.body,
        queryParams: req.query,
        headers: {
          'content-type': req.headers['content-type'],
          'user-agent': req.headers['user-agent'],
          'referer': req.headers['referer'],
        },
        userAgent: req.headers['user-agent'] as string,
        ip: req.ip || req.connection.remoteAddress,
      };

      this.logError(
        error,
        user?.id,
        user?.email,
        req.originalUrl,
        details
      ).catch(console.error);

      // Continue with normal error handling
      next(error);
    };
  }

  // Response interceptor to log HTTP error responses
  static responseLogger() {
    return (req: Request, res: Response, next: NextFunction) => {
      const originalSend = res.send;
      const originalJson = res.json;
      const originalStatus = res.status;
      
      let statusCode = 200;
      let responseBody: any;

      // Intercept status method
      res.status = function(code: number) {
        statusCode = code;
        return originalStatus.call(this, code);
      };

      // Intercept send method
      res.send = function(body: any) {
        responseBody = body;
        if (statusCode >= 400) {
          logHttpError();
        }
        return originalSend.call(this, body);
      };

      // Intercept json method
      res.json = function(body: any) {
        responseBody = body;
        if (statusCode >= 400) {
          logHttpError();
        }
        return originalJson.call(this, body);
      };

      const logHttpError = () => {
        // Skip logging 401 and 403 errors - these are expected authentication/authorization responses
        if (statusCode === 401 || statusCode === 403) {
          return;
        }

        const user = (req as any).user;
        const details: ErrorDetails = {
          endpoint: req.path,
          method: req.method,
          statusCode,
          requestBody: req.body,
          queryParams: req.query,
          headers: {
            'content-type': req.headers['content-type'],
            'user-agent': req.headers['user-agent'],
            'referer': req.headers['referer'],
          },
          userAgent: req.headers['user-agent'] as string,
          ip: req.ip || req.connection.remoteAddress,
        };

        const errorMessage = typeof responseBody === 'object' && responseBody?.message 
          ? responseBody.message 
          : `HTTP ${statusCode} Error`;

        ErrorLogger.logError(
          errorMessage,
          user?.id,
          user?.email,
          req.originalUrl,
          details
        ).catch(console.error);
      };

      next();
    };
  }
}

// Wrapper function for database operations with automatic error logging
export function withErrorLogging<T extends any[], R>(
  operation: string,
  fn: (...args: T) => Promise<R>,
  userId?: string,
  userEmail?: string
) {
  return async (...args: T): Promise<R> => {
    try {
      return await fn(...args);
    } catch (error) {
      await ErrorLogger.logDatabaseError(
        operation,
        error instanceof Error ? error : new Error(String(error)),
        userId,
        userEmail,
        { argCount: args.length }
      );
      throw error;
    }
  };
}

export default ErrorLogger;