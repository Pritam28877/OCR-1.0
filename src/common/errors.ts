import { FastifyReply } from 'fastify';

// Custom error classes
export class AppError extends Error {
  public statusCode: number;
  public code: string;
  public isOperational: boolean;
  public details?: any;

  constructor(message: string, statusCode: number, code: string, details?: any) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    this.details = details;

    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409, 'CONFLICT');
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class BadRequestError extends AppError {
  constructor(message: string) {
    super(message, 400, 'BAD_REQUEST');
  }
}

export class InternalServerError extends AppError {
  constructor(message: string = 'Internal server error') {
    super(message, 500, 'INTERNAL_SERVER_ERROR');
  }
}

// Error response interface
export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: any;
  };
}

// Error handler utility function
export function handleError(error: unknown, reply: FastifyReply): void {
  console.error('Error occurred:', error);

  // Handle custom app errors
  if (error instanceof AppError) {
    const response: ErrorResponse = {
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    };

    reply.status(error.statusCode).send(response);
    return;
  }

  // Handle Zod validation errors
  if (error && typeof error === 'object' && 'errors' in error && Array.isArray((error as any).errors)) {
    const zodError = error as any;
    const response: ErrorResponse = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: zodError.errors.map((err: any) => ({
          field: err.path.join('.'),
          message: err.message,
        })),
      },
    };

    reply.status(400).send(response);
    return;
  }

  // Handle MongoDB errors
  if (error instanceof Error) {
    // Duplicate key error
    if (error.message.includes('E11000') || error.message.includes('duplicate key')) {
      const response: ErrorResponse = {
        error: {
          code: 'DUPLICATE_KEY',
          message: 'Resource already exists',
        },
      };

      reply.status(409).send(response);
      return;
    }

    // Validation error
    if (error.message.includes('validation failed')) {
      const response: ErrorResponse = {
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message,
        },
      };

      reply.status(400).send(response);
      return;
    }

    // Cast error (invalid ObjectId)
    if (error.message.includes('Cast to ObjectId failed')) {
      const response: ErrorResponse = {
        error: {
          code: 'INVALID_ID',
          message: 'Invalid ID format',
        },
      };

      reply.status(400).send(response);
      return;
    }
  }

  // Generic error response
  const response: ErrorResponse = {
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  };

  reply.status(500).send(response);
}

// Global error handler for Fastify
export function createErrorHandler() {
  return async function errorHandler(error: Error, request: any, reply: any) {
    console.error('Global error handler:', error);

    // Handle Fastify validation errors
    if (error.name === 'FastifyError' && (error as any).statusCode) {
      const fastifyError = error as any;
      
      const response: ErrorResponse = {
        error: {
          code: fastifyError.code || 'FASTIFY_ERROR',
          message: fastifyError.message || 'Request error',
        },
      };

      reply.status(fastifyError.statusCode).send(response);
      return;
    }

    // Use the standard error handler
    handleError(error, reply);
  };
}

// Async error wrapper for route handlers
export function asyncHandler<T extends any[], R>(
  fn: (...args: T) => Promise<R>
) {
  return async (...args: T): Promise<R> => {
    try {
      return await fn(...args);
    } catch (error) {
      // For route handlers, we'll let the global error handler catch this
      throw error;
    }
  };
}
