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
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly FLUSH_INTERVAL = 10_000; // batch errors, flush every 10s
  private readonly MAX_QUEUE = 20; // cap queue to prevent memory growth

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
      this.logError(event.reason || 'Unhandled Promise Rejection', {
        url: window.location.href,
        userAgent: navigator.userAgent,
        timestamp: new Date().toISOString(),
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
    if (this.errorQueue.length >= this.MAX_QUEUE) return; // drop when queue full

    const errorDetails: ClientErrorDetails = {
      userAgent: navigator.userAgent,
      url: window.location.href,
      timestamp: new Date().toISOString(),
      ...details,
    };

    this.errorQueue.push({ error, details: errorDetails });

    // Schedule a flush if not already scheduled
    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => this.flushQueue(), this.FLUSH_INTERVAL);
    }
  }

  private async flushQueue() {
    this.flushTimer = null;
    if (this.isProcessing || this.errorQueue.length === 0) return;

    this.isProcessing = true;
    const batch = this.errorQueue.splice(0, this.MAX_QUEUE);

    for (const { error, details } of batch) {
      try {
        await this.sendErrorToBackend(error, details);
      } catch {
        break; // stop sending if backend unavailable
      }
    }

    this.isProcessing = false;
  }

  private async processErrorQueue() {
    // kept for compatibility — routes to flushQueue
    this.flushQueue();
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