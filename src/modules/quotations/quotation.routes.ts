import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { QuotationController } from './quotation.controller';
import { requireAdmin } from '../auth/jwt';
import { fastifyQuotationSchemas } from './quotation.schemas';

export async function quotationRoutes(fastify: FastifyInstance, options: FastifyPluginOptions): Promise<void> {
  const quotationController = new QuotationController();

  // All quotation routes require admin authentication
  fastify.addHook('preHandler', requireAdmin);

  // CRUD Routes

  // POST /quotations - Create new quotation
  fastify.post('/', {
    schema: fastifyQuotationSchemas.create,
    handler: quotationController.createQuotation.bind(quotationController),
  });

  // GET /quotations - List quotations with search, filtering, and pagination
  fastify.get('/', {
    schema: fastifyQuotationSchemas.list,
    handler: quotationController.listQuotations.bind(quotationController),
  });

  // GET /quotations/stats - Get quotation statistics
  fastify.get('/stats', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            total: { type: 'number' },
            drafts: { type: 'number' },
            finalized: { type: 'number' },
            totalValue: { type: 'number' },
            averageValue: { type: 'number' },
            recentActivity: {
              type: 'object',
              properties: {
                created: { type: 'number' },
                finalized: { type: 'number' },
              },
            },
          },
        },
      },
    },
    handler: quotationController.getQuotationStats.bind(quotationController),
  });

  // GET /quotations/:id - Get single quotation
  fastify.get('/:id', {
    schema: fastifyQuotationSchemas.get,
    handler: quotationController.getQuotation.bind(quotationController),
  });

  // PATCH /quotations/:id - Update quotation details (customer, notes, etc.)
  fastify.patch('/:id', {
    schema: fastifyQuotationSchemas.update,
    handler: quotationController.updateQuotation.bind(quotationController),
  });

  // DELETE /quotations/:id - Delete quotation
  fastify.delete('/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            message: { type: 'string' },
          },
        },
        404: {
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
    handler: quotationController.deleteQuotation.bind(quotationController),
  });

  // Quotation State Management

  // POST /quotations/:id/finalize - Finalize quotation (convert from DRAFT to FINAL)
  fastify.post('/:id/finalize', {
    schema: fastifyQuotationSchemas.finalize,
    handler: quotationController.finalizeQuotation.bind(quotationController),
  });

  // POST /quotations/:id/duplicate - Create a copy of existing quotation
  fastify.post('/:id/duplicate', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' },
        },
      },
      response: {
        201: {
          type: 'object',
          properties: {
            message: { type: 'string' },
            quotation: { type: 'object' },
          },
        },
        404: {
          type: 'object',
          properties: {
            error: { type: 'object' },
          },
        },
      },
    },
    handler: quotationController.duplicateQuotation.bind(quotationController),
  });

  // Line Item Management

  // POST /quotations/:id/items - Add line item to quotation
  fastify.post('/:id/items', {
    schema: fastifyQuotationSchemas.addItem,
    handler: quotationController.addLineItem.bind(quotationController),
  });

  // PATCH /quotations/:id/items/:index - Update specific line item
  fastify.patch('/:id/items/:index', {
    schema: fastifyQuotationSchemas.updateItem,
    handler: quotationController.updateLineItem.bind(quotationController),
  });

  // DELETE /quotations/:id/items/:index - Remove specific line item
  fastify.delete('/:id/items/:index', {
    schema: fastifyQuotationSchemas.removeItem,
    handler: quotationController.removeLineItem.bind(quotationController),
  });
}
