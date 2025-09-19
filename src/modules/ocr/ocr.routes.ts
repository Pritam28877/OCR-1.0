import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { OCRController } from './ocr.controller';
import { requireAdmin } from '../auth/jwt';

export async function ocrRoutes(fastify: FastifyInstance, options: FastifyPluginOptions): Promise<void> {
  const ocrController = new OCRController();

  // All OCR routes require admin authentication
  fastify.addHook('preHandler', requireAdmin);

  // POST /ocr/ingest - Upload and process image/PDF for OCR
  fastify.post('/ingest', {
    schema: {
      consumes: ['multipart/form-data'],
      description: 'Upload image or PDF file for OCR processing and draft quotation creation',
      body: {
        type: 'object',
        properties: {
          file: {
            type: 'string',
            format: 'binary',
            description: 'Image or PDF file to process',
          },
          customer: {
            type: 'string',
            description: 'JSON string with customer information (optional)',
          },
          notes: {
            type: 'string',
            description: 'Notes for the quotation (optional)',
          },
        },
        required: ['file'],
      },
      response: {
        201: {
          type: 'object',
          properties: {
            quotation: {
              type: 'object',
              properties: {
                _id: { type: 'string' },
                status: { type: 'string' },
                lineItems: { type: 'array' },
                totals: {
                  type: 'object',
                  properties: {
                    itemsSubTotal: { type: 'number' },
                    totalTax: { type: 'number' },
                    grandTotal: { type: 'number' },
                  },
                },
                ocrMeta: {
                  type: 'object',
                  properties: {
                    provider: { type: 'string' },
                    durationMs: { type: 'number' },
                    rawTextPreview: { type: 'string' },
                  },
                },
                createdAt: { type: 'string', format: 'date-time' },
              },
            },
            summary: {
              type: 'object',
              properties: {
                totalItemsFound: { type: 'number' },
                itemsMatched: { type: 'number' },
                averageConfidence: { type: 'number' },
                processingTimeMs: { type: 'number' },
              },
            },
            ocrResult: {
              type: 'object',
              properties: {
                rawText: { type: 'string' },
                confidence: { type: 'number' },
                provider: { type: 'string' },
                durationMs: { type: 'number' },
              },
            },
            parseResult: {
              type: 'object',
              properties: {
                items: { type: 'array' },
                summary: {
                  type: 'object',
                  properties: {
                    totalItems: { type: 'number' },
                    averageConfidence: { type: 'number' },
                  },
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
    handler: ocrController.ingestFile.bind(ocrController),
  });

  // POST /ocr/reprocess/:id - Reprocess existing quotation OCR
  fastify.post('/reprocess/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            description: 'Quotation ID to reprocess',
          },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            message: { type: 'string' },
            result: { type: 'object' },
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
    handler: ocrController.reprocessQuotation.bind(ocrController),
  });

  // GET /ocr/status - Get OCR provider status
  fastify.get('/status', {
    schema: {
      description: 'Get current OCR provider status and configuration',
      response: {
        200: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            available: { type: 'boolean' },
            configuration: {
              type: 'object',
              properties: {
                provider: { type: 'string' },
                languages: { type: 'array', items: { type: 'string' } },
                timeout: { type: 'number' },
              },
            },
          },
        },
      },
    },
    handler: ocrController.getStatus.bind(ocrController),
  });

  // POST /ocr/test - Test OCR functionality
  fastify.post('/test', {
    schema: {
      consumes: ['multipart/form-data'],
      description: 'Test OCR functionality with uploaded file (raw text extraction only)',
      body: {
        type: 'object',
        properties: {
          file: {
            type: 'string',
            format: 'binary',
            description: 'Image or PDF file to test OCR on',
          },
        },
        required: ['file'],
      },
      response: {
        200: {
          type: 'object',
          properties: {
            message: { type: 'string' },
            result: {
              type: 'object',
              properties: {
                provider: { type: 'string' },
                confidence: { type: 'number' },
                durationMs: { type: 'number' },
                textLength: { type: 'number' },
                blocksCount: { type: 'number' },
                rawText: { type: 'string' },
                preview: { type: 'string' },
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
    handler: ocrController.testOCR.bind(ocrController),
  });
}
