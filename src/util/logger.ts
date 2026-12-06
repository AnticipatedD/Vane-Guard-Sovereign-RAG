export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface LogContext {
  [key: string]: unknown;
}

export interface ErrorTrackingConfig {
  dsn?: string;
  environment?: string;
  service?: string;
}

export class Logger {
  private format: string;
  private dsn: string | null;
  private environment: string;

  constructor(config?: ErrorTrackingConfig) {
    // Read from process.env with fallbacks for Cloudflare Worker runtime environments
    const envObj = typeof process !== 'undefined' && process.env ? process.env : {};
    this.format = (envObj.LOG_FORMAT as string) || 'json';
    this.dsn = config?.dsn || (envObj.ERROR_TRACKING_DSN as string) || null;
    this.environment = config?.environment || (envObj.NODE_ENV as string) || 'development';
  }

  /**
   * Log structured payloads to stdout/stderr and dispatch errors to tracking endpoints if DSN is configured.
   */
  log(level: LogLevel, message: string, context: LogContext = {}): void {
    const payload = {
      level,
      message,
      environment: this.environment,
      timestamp: new Date().toISOString(),
      ...context,
    };

    if (this.format === 'json') {
      const output = JSON.stringify(payload);
      if (level === 'error') {
        console.error(output);
      } else if (level === 'warn') {
        console.warn(output);
      } else {
        console.log(output);
      }
    } else {
      const formattedText = `[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}`;
      if (level === 'error') {
        console.error(formattedText, context);
      } else if (level === 'warn') {
        console.warn(formattedText, context);
      } else {
        console.log(formattedText, context);
      }
    }

    if (level === 'error' && this.dsn) {
      this.dispatchErrorTracking(message, context);
    }
  }

  debug(message: string, context?: LogContext): void {
    this.log('debug', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.log('info', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.log('warn', message, context);
  }

  error(message: string | Error, context?: LogContext): void {
    if (message instanceof Error) {
      const errorContext: LogContext = {
        error_name: message.name,
        error_message: message.message,
        stack: message.stack,
        ...context,
      };
      this.log('error', message.message, errorContext);
    } else {
      this.log('error', message, context);
    }
  }

  /**
   * Safe fallback dispatch mechanism for ERROR_TRACKING_DSN (Sentry/OpenTelemetry compatible).
   */
  private dispatchErrorTracking(message: string, context: LogContext): void {
    try {
      if (!this.dsn) return;
      // Structured event payload sent to external error tracking service
      const event = {
        dsn: this.dsn,
        message,
        context,
        timestamp: new Date().toISOString(),
      };
      // In Cloudflare Worker edge environment, error reporting runs safely without breaking execution
      if (typeof fetch !== 'undefined') {
        fetch(this.dsn, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(event),
        }).catch((err) => {
          console.warn('[Logger] External error tracking dispatch failed silently:', err);
        });
      }
    } catch (err) {
      // Prevent error-tracking failures from crashing edge execution
      console.warn('[Logger] Error tracking execution failed:', err);
    }
  }
}

export const logger = new Logger();
