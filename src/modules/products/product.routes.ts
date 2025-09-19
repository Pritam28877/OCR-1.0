import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { ProductController } from './product.controller';
import { requireAdmin } from '../auth/jwt';
import { fastifyProductSchemas } from './product.schemas';

export async function productRoutes(fastify: FastifyInstance, options: FastifyPluginOptions): Promise<void> {
  const productController = new ProductController();

  // All product routes require admin authentication
  fastify.addHook('preHandler', requireAdmin);

  // CRUD Routes

  // POST /products - Create new product
  fastify.post('/', {
    schema: fastifyProductSchemas.create,
    handler: productController.createProduct.bind(productController),
  });

  // GET /products - List products with search and pagination
  fastify.get('/', {
    schema: fastifyProductSchemas.list,
    handler: productController.listProducts.bind(productController),
  });

  // GET /products/search - Search products by text
  fastify.get('/search', {
    schema: {
      querystring: {
        type: 'object',
        required: ['q'],
        properties: {
          q: {
            type: 'string',
            minLength: 1,
            description: 'Search query',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 50,
            default: 20,
            description: 'Maximum number of results',
          },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            products: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  _id: { type: 'string' },
                  sku: { type: 'string' },
                  name: { type: 'string' },
                  description: { type: 'string' },
                  unit: { type: 'string' },
                  basePrice: { type: 'number' },
                  gstPercent: { type: 'number' },
                  isActive: { type: 'boolean' },
                  createdAt: { type: 'string', format: 'date-time' },
                  updatedAt: { type: 'string', format: 'date-time' },
                },
              },
            },
          },
        },
      },
    },
    handler: productController.searchProducts.bind(productController),
  });

  // GET /products/stats - Get product statistics
  fastify.get('/stats', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            total: { type: 'number' },
            active: { type: 'number' },
            inactive: { type: 'number' },
            withSku: { type: 'number' },
            withoutSku: { type: 'number' },
            averagePrice: { type: 'number' },
            priceRange: {
              type: 'object',
              properties: {
                min: { type: 'number' },
                max: { type: 'number' },
              },
            },
          },
        },
      },
    },
    handler: productController.getProductStats.bind(productController),
  });

  // GET /products/:id - Get single product
  fastify.get('/:id', {
    schema: fastifyProductSchemas.get,
    handler: productController.getProduct.bind(productController),
  });

  // PATCH /products/:id - Update product
  fastify.patch('/:id', {
    schema: fastifyProductSchemas.update,
    handler: productController.updateProduct.bind(productController),
  });

  // DELETE /products/:id - Soft delete product (set inactive)
  fastify.delete('/:id', {
    schema: fastifyProductSchemas.delete,
    handler: productController.deleteProduct.bind(productController),
  });

  // Bulk Operations

  // POST /products/bulk/status - Bulk update product status
  fastify.post('/bulk/status', {
    schema: {
      body: {
        type: 'object',
        required: ['productIds', 'isActive'],
        properties: {
          productIds: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
            description: 'Array of product IDs to update',
          },
          isActive: {
            type: 'boolean',
            description: 'New active status for the products',
          },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            message: { type: 'string' },
            updated: { type: 'number' },
          },
        },
      },
    },
    handler: productController.bulkUpdateStatus.bind(productController),
  });

  // Excel Import/Export Routes

  // POST /products/import/excel - Import products from Excel
  fastify.post('/import/excel', {
    schema: {
      consumes: ['multipart/form-data'],
      description: 'Import products from Excel file',
      response: {
        200: {
          type: 'object',
          properties: {
            summary: {
              type: 'object',
              properties: {
                created: { type: 'number' },
                updated: { type: 'number' },
                skipped: { type: 'number' },
                total: { type: 'number' },
              },
            },
            errors: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  row: { type: 'number' },
                  reason: { type: 'string' },
                  data: { type: 'object' },
                },
              },
            },
            details: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  row: { type: 'number' },
                  action: { type: 'string', enum: ['created', 'updated', 'skipped'] },
                  product: {
                    type: 'object',
                    properties: {
                      sku: { type: 'string' },
                      name: { type: 'string' },
                    },
                  },
                  reason: { type: 'string' },
                },
              },
            },
          },
        },
        400: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
        },
      },
    },
    handler: productController.importExcel.bind(productController),
  });

  // GET /products/export/excel - Export products to Excel
  fastify.get('/export/excel', {
    schema: {
      description: 'Export all active products to Excel file',
      response: {
        200: {
          type: 'string',
          format: 'binary',
          description: 'Excel file with product data',
        },
      },
    },
    handler: productController.exportExcel.bind(productController),
  });

  // GET /products/import/template - Download Excel import template
  fastify.get('/import/template', {
    schema: {
      description: 'Download Excel template for product import',
      response: {
        200: {
          type: 'string',
          format: 'binary',
          description: 'Excel template file',
        },
      },
    },
    handler: productController.downloadTemplate.bind(productController),
  });
}
