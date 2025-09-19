import pino from 'pino';
import { appConfig } from '../config/env';

// Create logger instance
export const logger = pino({
  level: appConfig.logger.level,
  ...(appConfig.logger.prettyPrint && {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    },
  }),
  base: {
    env: appConfig.NODE_ENV,
  },
});

// Logger utility class with structured logging
export class Logger {
  private static instance: Logger;
  private logger: pino.Logger;

  private constructor() {
    this.logger = logger;
  }

  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  // Log levels
  error(message: string, data?: any): void {
    this.logger.error({ data }, message);
  }

  warn(message: string, data?: any): void {
    this.logger.warn({ data }, message);
  }

  info(message: string, data?: any): void {
    this.logger.info({ data }, message);
  }

  debug(message: string, data?: any): void {
    this.logger.debug({ data }, message);
  }

  trace(message: string, data?: any): void {
    this.logger.trace({ data }, message);
  }

  // Specialized logging methods
  logRequest(method: string, url: string, statusCode: number, responseTime: number): void {
    this.logger.info({
      type: 'request',
      method,
      url,
      statusCode,
      responseTime,
    }, `${method} ${url} - ${statusCode} (${responseTime}ms)`);
  }

  logError(error: Error, context?: any): void {
    this.logger.error({
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
      },
      context,
    }, `Error: ${error.message}`);
  }

  logAuthentication(success: boolean, email: string, ip?: string): void {
    this.logger.info({
      type: 'authentication',
      success,
      email,
      ip,
    }, `Authentication ${success ? 'successful' : 'failed'} for ${email}`);
  }

  logOCRProcessing(filename: string, duration: number, itemsFound: number, success: boolean): void {
    this.logger.info({
      type: 'ocr_processing',
      filename,
      duration,
      itemsFound,
      success,
    }, `OCR processing ${success ? 'completed' : 'failed'} for ${filename} (${duration}ms, ${itemsFound} items)`);
  }

  logDatabaseOperation(operation: string, collection: string, duration: number, success: boolean): void {
    this.logger.debug({
      type: 'database_operation',
      operation,
      collection,
      duration,
      success,
    }, `Database ${operation} on ${collection} - ${success ? 'success' : 'failed'} (${duration}ms)`);
  }

  logFileUpload(filename: string, size: number, mimetype: string): void {
    this.logger.info({
      type: 'file_upload',
      filename,
      size,
      mimetype,
    }, `File uploaded: ${filename} (${size} bytes, ${mimetype})`);
  }

  logQuotationActivity(action: string, quotationId: string, itemCount?: number): void {
    this.logger.info({
      type: 'quotation_activity',
      action,
      quotationId,
      itemCount,
    }, `Quotation ${action}: ${quotationId}${itemCount ? ` (${itemCount} items)` : ''}`);
  }

  logExcelOperation(operation: 'import' | 'export', filename: string, recordCount: number, duration: number): void {
    this.logger.info({
      type: 'excel_operation',
      operation,
      filename,
      recordCount,
      duration,
    }, `Excel ${operation}: ${filename} (${recordCount} records, ${duration}ms)`);
  }
}

// Export singleton instance
export const appLogger = Logger.getInstance();

// Fastify request logger plugin
export function createRequestLogger() {
  return function requestLogger(request: any, reply: any, done: any) {
    const start = Date.now();
    
    reply.addHook('onSend', (request: any, reply: any, payload: any, done: any) => {
      const duration = Date.now() - start;
      appLogger.logRequest(
        request.method,
        request.url,
        reply.statusCode,
        duration
      );
      done();
    });
    
    done();
  };
}

// Error logging middleware
export function logError(error: Error, context?: any): void {
  appLogger.logError(error, context);
}

// Performance timing utility
export class PerformanceTimer {
  private startTime: number;
  private label: string;

  constructor(label: string) {
    this.label = label;
    this.startTime = Date.now();
  }

  end(data?: any): number {
    const duration = Date.now() - this.startTime;
    appLogger.debug(`Performance: ${this.label}`, { duration, ...data });
    return duration;
  }
}

// Helper function to create performance timer
export function createTimer(label: string): PerformanceTimer {
  return new PerformanceTimer(label);
}

// Audit logging for sensitive operations
export class AuditLogger {
  static logUserAction(userId: string, action: string, resource: string, details?: any): void {
    appLogger.info(`Audit: User ${userId} performed ${action} on ${resource}`, {
      type: 'audit',
      userId,
      action,
      resource,
      details,
      timestamp: new Date().toISOString(),
    });
  }

  static logSystemAction(action: string, resource: string, details?: any): void {
    appLogger.info(`Audit: System performed ${action} on ${resource}`, {
      type: 'audit',
      action,
      resource,
      details,
      timestamp: new Date().toISOString(),
    });
  }

  static logDataAccess(userId: string, resource: string, operation: string): void {
    appLogger.info(`Data Access: User ${userId} ${operation} ${resource}`, {
      type: 'data_access',
      userId,
      resource,
      operation,
      timestamp: new Date().toISOString(),
    });
  }
}

export { AuditLogger as auditLogger };
