// Client-side error logger that captures JavaScript errors and sends them to the backend
import { apiRequest } from './queryClient';

interface ClientErrorDetails {
  userAgent: string;
  url: string;
  timestamp: string;
  componentStack?: string;
  userId?: string;
  userEmail?: string;
}

class ClientErrorLogger {
  private static instance: ClientErrorLogger;
  private isInitialized = false;
  private errorQueue: Array<{
    error: Error | string;
    details?: Partial<ClientErrorDetails>;
  }> = [];
  private isProcessing = false;

  static getInstance(): ClientErrorLogger {
    if (!ClientErrorLogger.instance) {
      ClientErrorLogger.instance = new ClientErrorLogger();
    }
    return ClientErrorLogger.instance;
  }

  initialize() {
    if (this.isInitialized) return;

    // Capture unhandled JavaScript errors
    window.addEventListener('error', (event) => {
      this.logError(event.error || event.message, {
        url: event.filename || window.location.href,
        userAgent: navigator.userAgent,
        timestamp: new Date().toISOString(),
      });
    });

    // Capture unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      // Prevent the default browser behavior
      event.preventDefault();
      
      const reason = event.reason;
      const errorMessage = reason instanceof Error ? reason.message : 
                          typeof reason === 'string' ? reason : 
                          'Unhandled Promise Rejection';
      
      this.logError(errorMessage, {
        url: window.location.href,
        userAgent: navigator.userAgent,
        timestamp: new Date().toISOString(),
        componentStack: reason instanceof Error ? reason.stack : undefined,
      });
    });

    // Capture console errors
    const originalConsoleError = console.error;
    console.error = (...args: any[]) => {
      // Call original console.error first
      originalConsoleError.apply(console, args);
      
      // Log to our system
      const errorMessage = args.map(arg => 
        typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
      ).join(' ');
      
      this.logError(errorMessage, {
        url: window.location.href,
        userAgent: navigator.userAgent,
        timestamp: new Date().toISOString(),
      });
    };

    this.isInitialized = true;
    console.log('Client error logger initialized');
  }

  async logError(error: Error | string, details?: Partial<ClientErrorDetails>) {
    const errorDetails: ClientErrorDetails = {
      userAgent: navigator.userAgent,
      url: window.location.href,
      timestamp: new Date().toISOString(),
      ...details,
    };

    // Queue the error for processing
    this.errorQueue.push({ error, details: errorDetails });
    
    // Process the queue
    this.processErrorQueue();
  }

  private async processErrorQueue() {
    if (this.isProcessing || this.errorQueue.length === 0) return;
    
    this.isProcessing = true;

    while (this.errorQueue.length > 0) {
      const { error, details } = this.errorQueue.shift()!;
      
      try {
        await this.sendErrorToBackend(error, details);
      } catch (sendError) {
        // If sending fails, log to console but don't re-queue to avoid infinite loops
        console.warn('Failed to send error to backend:', sendError);
        break; // Stop processing if backend is unavailable
      }
    }

    this.isProcessing = false;
  }

  private async sendErrorToBackend(error: Error | string, details?: Partial<ClientErrorDetails>) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : undefined;

    const payload = {
      errorType: 'CLIENT_ERROR',
      errorMessage,
      errorStack,
      errorDetails: details,
      url: details?.url || window.location.href,
      userAgent: details?.userAgent || navigator.userAgent,
    };

    try {
      // Use a timeout to prevent hanging requests
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

      await fetch('/api/error-logs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        credentials: 'include',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
    } catch (fetchError) {
      // Don't use apiRequest here to avoid potential infinite loops
      throw fetchError;
    }
  }

  // Method to manually log errors from React components
  logReactError(error: Error, errorInfo?: { componentStack?: string }) {
    this.logError(error, {
      componentStack: errorInfo?.componentStack,
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
    });
  }

  // Method to log API errors
  logApiError(error: Error | string, endpoint: string, method: string, statusCode?: number) {
    this.logError(error, {
      url: `API: ${method} ${endpoint}`,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
      componentStack: `HTTP ${statusCode || 'Unknown'} - ${method} ${endpoint}`,
    });
  }

  // Method to log custom application errors
  logCustomError(message: string, context?: Record<string, any>) {
    this.logError(message, {
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
      componentStack: context ? JSON.stringify(context) : undefined,
    });
  }
}

export const clientErrorLogger = ClientErrorLogger.getInstance();

// React Error Boundary helper
export class ErrorBoundary extends Error {
  constructor(message: string, public componentStack?: string) {
    super(message);
    this.name = 'ErrorBoundary';
  }
}

// Hook for logging errors in React components
export const useErrorLogger = () => {
  return {
    logError: (error: Error | string, context?: Record<string, any>) => {
      clientErrorLogger.logCustomError(
        error instanceof Error ? error.message : String(error),
        context
      );
    },
    logApiError: (error: Error | string, endpoint: string, method: string, statusCode?: number) => {
      clientErrorLogger.logApiError(error, endpoint, method, statusCode);
    },
  };
};

export default clientErrorLogger;