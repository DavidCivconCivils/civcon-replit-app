// Error logging utility for capturing client-side errors
import { apiRequest } from './queryClient';

interface ErrorLogData {
  errorType: string;
  errorMessage: string;
  errorStack?: string;
  errorDetails?: any;
  url?: string;
  userAgent?: string;
}

class ErrorLogger {
  private static instance: ErrorLogger;
  private isInitialized = false;

  static getInstance(): ErrorLogger {
    if (!ErrorLogger.instance) {
      ErrorLogger.instance = new ErrorLogger();
    }
    return ErrorLogger.instance;
  }

  initialize() {
    if (this.isInitialized) return;

    // Capture JavaScript errors
    window.addEventListener('error', (event) => {
      this.logError({
        errorType: 'javascript',
        errorMessage: event.message,
        errorStack: event.error?.stack,
        url: event.filename || window.location.href,
        userAgent: navigator.userAgent,
        errorDetails: {
          lineno: event.lineno,
          colno: event.colno,
          source: event.filename
        }
      });
    });

    // Capture unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      this.logError({
        errorType: 'unhandled_promise',
        errorMessage: event.reason?.message || String(event.reason),
        errorStack: event.reason?.stack,
        url: window.location.href,
        userAgent: navigator.userAgent,
        errorDetails: {
          reason: event.reason
        }
      });
    });

    // Capture console errors
    const originalConsoleError = console.error;
    console.error = (...args) => {
      // Call original console.error first
      originalConsoleError.apply(console, args);
      
      // Log to our system
      this.logError({
        errorType: 'console',
        errorMessage: args.map(arg => 
          typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
        ).join(' '),
        url: window.location.href,
        userAgent: navigator.userAgent,
        errorDetails: {
          arguments: args
        }
      });
    };

    this.isInitialized = true;
  }

  async logError(errorData: ErrorLogData) {
    try {
      // Use fetch directly since apiRequest is for authenticated requests with different signature
      await fetch('/api/error-logs', {
        method: 'POST',
        body: JSON.stringify(errorData),
        headers: {
          'Content-Type': 'application/json',
        },
      });
    } catch (error) {
      // Don't log errors from the error logger itself to avoid infinite loops
      console.warn('Failed to log error to server:', error);
    }
  }

  // Manual error logging for specific cases
  async logManualError(message: string, details?: any) {
    await this.logError({
      errorType: 'manual',
      errorMessage: message,
      url: window.location.href,
      userAgent: navigator.userAgent,
      errorDetails: details
    });
  }

  // Log API errors
  async logApiError(endpoint: string, error: any, requestData?: any) {
    await this.logError({
      errorType: 'api',
      errorMessage: `API Error: ${endpoint} - ${error.message || String(error)}`,
      errorStack: error.stack,
      url: window.location.href,
      userAgent: navigator.userAgent,
      errorDetails: {
        endpoint,
        requestData,
        error: error
      }
    });
  }
}

export const errorLogger = ErrorLogger.getInstance();