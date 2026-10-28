// Client-side error logger that captures uncaught errors and sends them to the
// backend. It never overrides console methods and must never throw itself.

interface ClientErrorDetails {
  userAgent: string;
  url: string;
  timestamp: string;
  componentStack?: string;
}

const FLUSH_INTERVAL_MS = 10_000;
const MAX_QUEUE = 20;
const MAX_PER_MINUTE = 10;
const DEDUPE_WINDOW_MS = 60_000;
const MAX_TEXT = 4000;

// Noise that isn't actionable (browser quirks, network drops, socket churn).
const IGNORED_PATTERNS = [
  /ResizeObserver loop/i,
  /websocket/i,
  /Failed to fetch/i,
  /NetworkError/i,
  /Load failed/i,
  /AbortError/i,
  /Session expired/i,
];

function truncate(text: string, max = MAX_TEXT): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

// JSON.stringify that survives circular references, Errors and odd values.
export function safeStringify(value: unknown): string {
  const seen = new WeakSet<object>();
  try {
    const result = JSON.stringify(value, (_key, val) => {
      if (val instanceof Error) {
        return { name: val.name, message: val.message, stack: val.stack };
      }
      if (typeof val === "bigint") return val.toString();
      if (typeof val === "function") return `[Function ${val.name || "anonymous"}]`;
      if (val && typeof val === "object") {
        if (seen.has(val)) return "[Circular]";
        seen.add(val);
      }
      return val;
    });
    return result ?? String(value);
  } catch {
    try {
      return String(value);
    } catch {
      return "[Unserialisable]";
    }
  }
}

function describe(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) {
    return { message: `${error.name}: ${error.message}`, stack: error.stack };
  }
  if (typeof error === "string") return { message: error };
  return { message: safeStringify(error) };
}

class ClientErrorLogger {
  private static instance: ClientErrorLogger;
  private isInitialized = false;
  private errorQueue: Array<{ message: string; stack?: string; details: ClientErrorDetails }> = [];
  private isProcessing = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private recent = new Map<string, number>();
  private sentTimestamps: number[] = [];

  static getInstance(): ClientErrorLogger {
    if (!ClientErrorLogger.instance) {
      ClientErrorLogger.instance = new ClientErrorLogger();
    }
    return ClientErrorLogger.instance;
  }

  initialize() {
    if (this.isInitialized) return;

    window.addEventListener('error', (event) => {
      this.logError(event.error || event.message, {
        url: event.filename || window.location.href,
      });
    });

    window.addEventListener('unhandledrejection', (event) => {
      this.logError(event.reason || 'Unhandled Promise Rejection');
    });

    this.isInitialized = true;
  }

  logError(error: unknown, details?: Partial<ClientErrorDetails>) {
    try {
      const { message, stack } = describe(error);
      if (!message || IGNORED_PATTERNS.some((pattern) => pattern.test(message))) return;

      const now = Date.now();
      const key = message.slice(0, 300);
      const lastSeen = this.recent.get(key);
      if (lastSeen !== undefined && now - lastSeen < DEDUPE_WINDOW_MS) return;
      this.recent.set(key, now);
      if (this.recent.size > 100) {
        this.recent.forEach((seenAt, k) => {
          if (now - seenAt >= DEDUPE_WINDOW_MS) this.recent.delete(k);
        });
      }

      this.sentTimestamps = this.sentTimestamps.filter((t) => now - t < 60_000);
      if (this.sentTimestamps.length >= MAX_PER_MINUTE) return;
      if (this.errorQueue.length >= MAX_QUEUE) return;
      this.sentTimestamps.push(now);

      this.errorQueue.push({
        message: truncate(message),
        stack: stack ? truncate(stack) : undefined,
        details: {
          userAgent: navigator.userAgent,
          url: window.location.href,
          timestamp: new Date().toISOString(),
          ...details,
        },
      });

      if (!this.flushTimer) {
        this.flushTimer = setTimeout(() => this.flushQueue(), FLUSH_INTERVAL_MS);
      }
    } catch {
      // Logging must never break the app.
    }
  }

  private async flushQueue() {
    this.flushTimer = null;
    if (this.isProcessing || this.errorQueue.length === 0) return;

    this.isProcessing = true;
    const batch = this.errorQueue.splice(0, MAX_QUEUE);

    for (const entry of batch) {
      const sent = await this.sendErrorToBackend(entry);
      if (!sent) break; // backend unavailable; drop the rest
    }

    this.isProcessing = false;
  }

  private async sendErrorToBackend(entry: { message: string; stack?: string; details: ClientErrorDetails }): Promise<boolean> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      // Plain fetch, not apiRequest: a 401 here must not trigger a redirect.
      const res = await fetch('/api/error-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: safeStringify({
          errorType: 'CLIENT_ERROR',
          errorMessage: entry.message,
          errorStack: entry.stack,
          errorDetails: entry.details,
          url: entry.details.url,
          userAgent: entry.details.userAgent,
        }),
        credentials: 'include',
        signal: controller.signal,
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  logReactError(error: Error, errorInfo?: { componentStack?: string }) {
    this.logError(error, { componentStack: errorInfo?.componentStack });
  }

  logApiError(error: Error | string, endpoint: string, method: string, statusCode?: number) {
    this.logError(error, {
      url: `API: ${method} ${endpoint}`,
      componentStack: `HTTP ${statusCode || 'Unknown'} - ${method} ${endpoint}`,
    });
  }

  logCustomError(message: string, context?: Record<string, any>) {
    this.logError(message, {
      componentStack: context ? truncate(safeStringify(context)) : undefined,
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
