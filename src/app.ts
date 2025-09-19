import Fastify, { FastifyInstance } from 'fastify';
import { appConfig } from './config/env';
import { connectToDatabase } from './db/connect';
import { createErrorHandler } from './common/errors';
import { appLogger } from './common/logger';
import { AuthService } from './modules/auth/auth.service';

// Route imports
import { authRoutes } from './modules/auth/auth.routes';
import { productRoutes } from './modules/products/product.routes';
import { quotationRoutes } from './modules/quotations/quotation.routes';
import { ocrRoutes } from './modules/ocr/ocr.routes';

export async function buildApp(): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: {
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
    },
    trustProxy: true,
    bodyLimit: 16 * 1024 * 1024, // 16MB body limit
  });

  // Register plugins
  await registerPlugins(fastify);

  // Register routes
  await registerRoutes(fastify);

  // Set global error handler
  fastify.setErrorHandler(createErrorHandler());

  // Health check endpoint
  fastify.get('/health', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            status: { type: 'string' },
            timestamp: { type: 'string' },
            uptime: { type: 'number' },
            environment: { type: 'string' },
            database: { type: 'string' },
            version: { type: 'string' },
          },
        },
      },
    },
  }, async (request, reply) => {
    const { dbConnection } = await import('./db/connect');
    
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: appConfig.NODE_ENV,
      database: dbConnection.isConnectionHealthy() ? 'connected' : 'disconnected',
      version: process.env.npm_package_version || '1.0.0',
    };
  });

  // Root endpoint with API info
  fastify.get('/', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            version: { type: 'string' },
            description: { type: 'string' },
            endpoints: { type: 'array', items: { type: 'string' } },
            docs: { type: 'string' },
          },
        },
      },
    },
  }, async (request, reply) => {
    return {
      name: 'OCR Quotation Backend',
      version: '1.0.0',
      description: 'Production-ready backend for OCR-based quotation management',
      endpoints: [
        'GET /health - Health check',
        'POST /auth/login - User authentication',
        'GET /auth/me - Get current user',
        'GET /products - List products',
        'POST /products - Create product',
        'POST /products/import/excel - Import products from Excel',
        'GET /products/export/excel - Export products to Excel',
        'POST /ocr/ingest - Process image/PDF for OCR',
        'GET /ocr/status - OCR provider status',
        'GET /quotations - List quotations',
        'POST /quotations - Create quotation',
        'POST /quotations/:id/finalize - Finalize quotation',
      ],
      docs: '/documentation',
    };
  });

  return fastify;
}

async function registerPlugins(fastify: FastifyInstance): Promise<void> {
  // CORS
  await fastify.register(require('@fastify/cors'), {
    origin: appConfig.cors.origin,
    methods: appConfig.cors.methods,
    allowedHeaders: appConfig.cors.allowedHeaders,
    credentials: true,
  });

  // Multipart support for file uploads
  await fastify.register(import('@fastify/multipart'), {
    limits: {
      fieldNameSize: 200,
      fieldSize: 1024 * 1024, // 1MB
      fields: 10,
      fileSize: appConfig.upload.maxFileSize,
      files: 1,
      headerPairs: 2000,
    },
  });

  // JWT support
  await fastify.register(import('@fastify/jwt'), {
    secret: appConfig.jwt.secret,
    sign: {
      expiresIn: appConfig.jwt.expiresIn,
      algorithm: appConfig.jwt.algorithm,
    },
  });

  // Rate limiting
  await fastify.register(require('@fastify/rate-limit'), {
    max: appConfig.rateLimit.max,
    timeWindow: appConfig.rateLimit.timeWindow,
    skipOnError: true,
    ban: 5, // Ban after 5 violations
    cache: 10000, // Cache size
    allowList: ['127.0.0.1', '::1'], // Whitelist localhost
    continueExceeding: true,
  });

  // Request logging
  fastify.addHook('onRequest', async (request: any, reply: any) => {
    (request as any).startTime = Date.now();
  });
  
  fastify.addHook('onSend', async (request: any, reply: any, payload: any) => {
    const duration = Date.now() - ((request as any).startTime || Date.now());
    appLogger.logRequest(
      request.method,
      request.url,
      reply.statusCode,
      duration
    );
    return payload;
  });

  // Request ID for tracing
  fastify.addHook('onRequest', async (request, reply) => {
    const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
    request.headers['x-request-id'] = requestId;
    reply.header('x-request-id', requestId);
  });
}

async function registerRoutes(fastify: FastifyInstance): Promise<void> {
  // API v1 routes
  await fastify.register(async function apiV1(fastify) {
    // Authentication routes
    await fastify.register(authRoutes, { prefix: '/auth' });

    // Product management routes
    await fastify.register(productRoutes, { prefix: '/products' });

    // Quotation management routes
    await fastify.register(quotationRoutes, { prefix: '/quotations' });

    // OCR processing routes
    await fastify.register(ocrRoutes, { prefix: '/ocr' });
  }, { prefix: '' }); // No prefix for now, can add /api/v1 later if needed
}

// Application startup
export async function startApp(): Promise<FastifyInstance> {
  try {
    appLogger.info('Starting OCR Quotation Backend...');

    // Connect to database
    appLogger.info('Connecting to database...');
    await connectToDatabase();

    // Ensure admin user exists
    appLogger.info('Ensuring admin user exists...');
    const authService = new AuthService();
    await authService.ensureAdminExists(
      appConfig.ADMIN_EMAIL,
      appConfig.ADMIN_PASSWORD
    );

    // Build and start Fastify app
    appLogger.info('Building Fastify application...');
    const app = await buildApp();

    // Start server
    const host = appConfig.NODE_ENV === 'production' ? '0.0.0.0' : 'localhost';
    await app.listen({
      port: appConfig.PORT,
      host,
    });

    appLogger.info(`🚀 Server running on http://${host}:${appConfig.PORT}`);
    appLogger.info(`📚 API documentation available at http://${host}:${appConfig.PORT}/`);
    appLogger.info(`🏥 Health check available at http://${host}:${appConfig.PORT}/health`);

    // Log environment info
    appLogger.info('Application started successfully', {
      environment: appConfig.NODE_ENV,
      port: appConfig.PORT,
      ocrProvider: appConfig.ocr.provider,
      logLevel: appConfig.logger.level,
    });

    return app;

  } catch (error) {
    appLogger.error('Failed to start application', error);
    process.exit(1);
  }
}

// Graceful shutdown handling
process.on('SIGTERM', async () => {
  appLogger.info('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', async () => {
  appLogger.info('SIGINT received, shutting down gracefully...');
  process.exit(0);
});

process.on('uncaughtException', (error) => {
  appLogger.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  appLogger.error('Unhandled Rejection', { promise, reason });
  process.exit(1);
});

// Start the application if this file is run directly
if (require.main === module) {
  startApp().catch((error) => {
    console.error('Failed to start application:', error);
    process.exit(1);
  });
}
