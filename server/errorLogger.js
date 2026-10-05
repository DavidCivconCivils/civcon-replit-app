import { db } from './db';
import { errorLogs } from '@shared/schema';
export class ErrorLogger {
    static async logError(error, userId, userEmail, url, details) {
        try {
            const errorMessage = error instanceof Error ? error.message : String(error);
            const errorStack = error instanceof Error ? error.stack : null;
            const logData = {
                userId: userId || null,
                userEmail: userEmail || null,
                errorType: details?.statusCode ? `HTTP_${details.statusCode}` : 'APPLICATION_ERROR',
                errorMessage,
                errorStack,
                errorDetails: JSON.stringify({
                    ...details,
                    timestamp: new Date().toISOString(),
                }),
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
                details: details || {}
            });
        }
        catch (logError) {
            // Don't let logging errors break the application
            console.error('Failed to log error to database:', logError);
            console.error('Original error:', error);
        }
    }
    static async logDatabaseError(operation, error, userId, userEmail, queryDetails) {
        const details = {
            endpoint: `DATABASE_${operation}`,
            method: 'DATABASE',
            statusCode: 500,
            requestBody: queryDetails,
        };
        await this.logError(error, userId, userEmail, `database://${operation}`, details);
    }
    // Middleware to automatically log HTTP errors
    static errorMiddleware() {
        return (error, req, res, next) => {
            const statusCode = error.statusCode || error.status || 500;
            const user = req.user;
            const details = {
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
                userAgent: req.headers['user-agent'],
                ip: req.ip || req.connection.remoteAddress,
            };
            this.logError(error, user?.id, user?.email, req.originalUrl, details).catch(console.error);
            // Continue with normal error handling
            next(error);
        };
    }
    // Response interceptor to log HTTP error responses
    static responseLogger() {
        return (req, res, next) => {
            const originalSend = res.send;
            const originalJson = res.json;
            const originalStatus = res.status;
            let statusCode = 200;
            let responseBody;
            // Intercept status method
            res.status = function (code) {
                statusCode = code;
                return originalStatus.call(this, code);
            };
            // Intercept send method
            res.send = function (body) {
                responseBody = body;
                if (statusCode >= 400) {
                    logHttpError();
                }
                return originalSend.call(this, body);
            };
            // Intercept json method
            res.json = function (body) {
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
                const user = req.user;
                const details = {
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
                    userAgent: req.headers['user-agent'],
                    ip: req.ip || req.connection.remoteAddress,
                };
                const errorMessage = typeof responseBody === 'object' && responseBody?.message
                    ? responseBody.message
                    : `HTTP ${statusCode} Error`;
                ErrorLogger.logError(errorMessage, user?.id, user?.email, req.originalUrl, details).catch(console.error);
            };
            next();
        };
    }
}
// Wrapper function for database operations with automatic error logging
export function withErrorLogging(operation, fn, userId, userEmail) {
    return async (...args) => {
        try {
            return await fn(...args);
        }
        catch (error) {
            await ErrorLogger.logDatabaseError(operation, error instanceof Error ? error : new Error(String(error)), userId, userEmail, { args });
            throw error;
        }
    };
}
export default ErrorLogger;
