import { z } from 'zod';
import { QuotationStatus, DiscountType, LineItemSource } from '../../db/models/Quotation';

// Customer schema
export const customerSchema = z.object({
  name: z.string().trim().max(100, 'Customer name cannot exceed 100 characters').optional(),
  email: z.string().email().toLowerCase().optional(),
  phone: z.string().trim().regex(/^[\+]?[0-9\s\-\(\)]{10,15}$/, 'Invalid phone number format').optional(),
  address: z.string().trim().max(500, 'Address cannot exceed 500 characters').optional(),
});

export type CustomerRequest = z.infer<typeof customerSchema>;

// Discount schema
export const discountSchema = z.object({
  type: z.enum([DiscountType.PERCENT, DiscountType.FLAT]),
  value: z.number().min(0, 'Discount value cannot be negative'),
}).refine(data => {
  if (data.type === DiscountType.PERCENT && data.value > 100) {
    return false;
  }
  return true;
}, {
  message: 'Percentage discount cannot exceed 100%',
});

export type DiscountRequest = z.infer<typeof discountSchema>;

// Line item schema for creation/updates
export const lineItemSchema = z.object({
  productId: z.string().optional(),
  sku: z.string().trim().toUpperCase().optional(),
  name: z.string().trim().min(1, 'Line item name is required').max(200, 'Item name cannot exceed 200 characters'),
  qty: z.number().min(0, 'Quantity cannot be negative'),
  unit: z.string().trim().max(20, 'Unit cannot exceed 20 characters').default('unit').optional(),
  unitPrice: z.number().min(0, 'Unit price cannot be negative'),
  gstPercent: z.number().min(0, 'GST percentage cannot be negative').max(100, 'GST percentage cannot exceed 100%').default(0).optional(),
  discounts: z.array(discountSchema).default([]).optional(),
  source: z.enum([LineItemSource.OCR, LineItemSource.MANUAL, LineItemSource.MATCHED]).default(LineItemSource.MANUAL).optional(),
  confidence: z.number().min(0).max(1).optional(),
});

export type LineItemRequest = z.infer<typeof lineItemSchema>;

// Create quotation schema
export const createQuotationSchema = z.object({
  customer: customerSchema.optional(),
  lineItems: z.array(lineItemSchema).default([]),
  currency: z.string().toUpperCase().regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter code').default('INR').optional(),
  notes: z.string().trim().max(2000, 'Notes cannot exceed 2000 characters').optional(),
});

export type CreateQuotationRequest = z.infer<typeof createQuotationSchema>;

// Update quotation schema
export const updateQuotationSchema = z.object({
  customer: customerSchema.optional(),
  currency: z.string().toUpperCase().regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter code').optional(),
  notes: z.string().trim().max(2000, 'Notes cannot exceed 2000 characters').optional(),
});

export type UpdateQuotationRequest = z.infer<typeof updateQuotationSchema>;

// Query parameters for listing quotations
export const listQuotationsSchema = z.object({
  status: z.enum([QuotationStatus.DRAFT, QuotationStatus.FINAL]).optional(),
  page: z.string().transform(val => parseInt(val, 10)).pipe(z.number().int().min(1)).default('1').optional(),
  limit: z.string().transform(val => parseInt(val, 10)).pipe(z.number().int().min(1).max(100)).default('10').optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'grandTotal']).default('createdAt').optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc').optional(),
  search: z.string().trim().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

export type ListQuotationsQuery = z.infer<typeof listQuotationsSchema>;

// Response schemas
export const quotationResponseSchema = z.object({
  _id: z.string(),
  status: z.enum([QuotationStatus.DRAFT, QuotationStatus.FINAL]),
  customer: customerSchema.optional(),
  lineItems: z.array(z.object({
    productId: z.string().optional(),
    sku: z.string().optional(),
    name: z.string(),
    qty: z.number(),
    unit: z.string(),
    unitPrice: z.number(),
    gstPercent: z.number(),
    discounts: z.array(discountSchema),
    subTotal: z.number(),
    taxAmount: z.number(),
    total: z.number(),
    source: z.enum([LineItemSource.OCR, LineItemSource.MANUAL, LineItemSource.MATCHED]),
    confidence: z.number().optional(),
  })),
  currency: z.string(),
  notes: z.string().optional(),
  totals: z.object({
    itemsSubTotal: z.number(),
    totalTax: z.number(),
    grandTotal: z.number(),
  }),
  ocrMeta: z.object({
    filePath: z.string(),
    rawTextPreview: z.string().optional(),
    provider: z.string(),
    durationMs: z.number().optional(),
  }).optional(),
  createdBy: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type QuotationResponse = z.infer<typeof quotationResponseSchema>;

// List response with pagination
export const listQuotationsResponseSchema = z.object({
  quotations: z.array(quotationResponseSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    pages: z.number(),
  }),
});

export type ListQuotationsResponse = z.infer<typeof listQuotationsResponseSchema>;

// OCR processing request schema
export const ocrProcessRequestSchema = z.object({
  customer: customerSchema.optional(),
  notes: z.string().trim().max(2000).optional(),
});

export type OCRProcessRequest = z.infer<typeof ocrProcessRequestSchema>;

// Fastify schema definitions for documentation
export const fastifyQuotationSchemas = {
  create: {
    body: {
      type: 'object',
      properties: {
        customer: {
          type: 'object',
          properties: {
            name: { type: 'string', maxLength: 100 },
            email: { type: 'string', format: 'email' },
            phone: { type: 'string', pattern: '^[\\+]?[0-9\\s\\-\\(\\)]{10,15}$' },
            address: { type: 'string', maxLength: 500 },
          },
        },
        lineItems: {
          type: 'array',
          items: {
            type: 'object',
            required: ['name', 'qty', 'unitPrice'],
            properties: {
              productId: { type: 'string' },
              sku: { type: 'string' },
              name: { type: 'string', minLength: 1, maxLength: 200 },
              qty: { type: 'number', minimum: 0 },
              unit: { type: 'string', maxLength: 20, default: 'unit' },
              unitPrice: { type: 'number', minimum: 0 },
              gstPercent: { type: 'number', minimum: 0, maximum: 100, default: 0 },
              discounts: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['type', 'value'],
                  properties: {
                    type: { type: 'string', enum: ['PERCENT', 'FLAT'] },
                    value: { type: 'number', minimum: 0 },
                  },
                },
              },
              source: { type: 'string', enum: ['OCR', 'MANUAL', 'MATCHED'], default: 'MANUAL' },
              confidence: { type: 'number', minimum: 0, maximum: 1 },
            },
          },
        },
        currency: { type: 'string', pattern: '^[A-Z]{3}$', default: 'INR' },
        notes: { type: 'string', maxLength: 2000 },
      },
    },
    response: {
      201: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          status: { type: 'string', enum: ['DRAFT', 'FINAL'] },
          customer: { type: 'object' },
          lineItems: { type: 'array' },
          currency: { type: 'string' },
          notes: { type: 'string' },
          totals: {
            type: 'object',
            properties: {
              itemsSubTotal: { type: 'number' },
              totalTax: { type: 'number' },
              grandTotal: { type: 'number' },
            },
          },
          createdBy: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },

  list: {
    querystring: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['DRAFT', 'FINAL'] },
        page: { type: 'integer', minimum: 1, default: 1 },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
        sortBy: { type: 'string', enum: ['createdAt', 'updatedAt', 'grandTotal'], default: 'createdAt' },
        sortOrder: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
        search: { type: 'string' },
        startDate: { type: 'string', format: 'date-time' },
        endDate: { type: 'string', format: 'date-time' },
      },
    },
    response: {
      200: {
        type: 'object',
        properties: {
          quotations: { type: 'array' },
          pagination: {
            type: 'object',
            properties: {
              page: { type: 'number' },
              limit: { type: 'number' },
              total: { type: 'number' },
              pages: { type: 'number' },
            },
          },
        },
      },
    },
  },

  get: {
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
          _id: { type: 'string' },
          status: { type: 'string' },
          customer: { type: 'object' },
          lineItems: { type: 'array' },
          totals: { type: 'object' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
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

  update: {
    params: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
      },
    },
    body: {
      type: 'object',
      properties: {
        customer: {
          type: 'object',
          properties: {
            name: { type: 'string', maxLength: 100 },
            email: { type: 'string', format: 'email' },
            phone: { type: 'string' },
            address: { type: 'string', maxLength: 500 },
          },
        },
        currency: { type: 'string', pattern: '^[A-Z]{3}$' },
        notes: { type: 'string', maxLength: 2000 },
      },
    },
    response: {
      200: { type: 'object' },
      404: {
        type: 'object',
        properties: {
          error: { type: 'object' },
        },
      },
    },
  },

  finalize: {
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
          quotation: { type: 'object' },
        },
      },
      400: {
        type: 'object',
        properties: {
          error: { type: 'object' },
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

  addItem: {
    params: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
      },
    },
    body: {
      type: 'object',
      required: ['name', 'qty', 'unitPrice'],
      properties: {
        productId: { type: 'string' },
        sku: { type: 'string' },
        name: { type: 'string', minLength: 1, maxLength: 200 },
        qty: { type: 'number', minimum: 0 },
        unit: { type: 'string', maxLength: 20, default: 'unit' },
        unitPrice: { type: 'number', minimum: 0 },
        gstPercent: { type: 'number', minimum: 0, maximum: 100, default: 0 },
        discounts: { type: 'array' },
        source: { type: 'string', enum: ['OCR', 'MANUAL', 'MATCHED'], default: 'MANUAL' },
      },
    },
    response: {
      200: { type: 'object' },
      400: { type: 'object' },
      404: { type: 'object' },
    },
  },

  updateItem: {
    params: {
      type: 'object',
      required: ['id', 'index'],
      properties: {
        id: { type: 'string' },
        index: { type: 'integer', minimum: 0 },
      },
    },
    body: {
      type: 'object',
      properties: {
        productId: { type: 'string' },
        sku: { type: 'string' },
        name: { type: 'string', minLength: 1, maxLength: 200 },
        qty: { type: 'number', minimum: 0 },
        unit: { type: 'string', maxLength: 20 },
        unitPrice: { type: 'number', minimum: 0 },
        gstPercent: { type: 'number', minimum: 0, maximum: 100 },
        discounts: { type: 'array' },
      },
    },
    response: {
      200: { type: 'object' },
      400: { type: 'object' },
      404: { type: 'object' },
    },
  },

  removeItem: {
    params: {
      type: 'object',
      required: ['id', 'index'],
      properties: {
        id: { type: 'string' },
        index: { type: 'integer', minimum: 0 },
      },
    },
    response: {
      200: { type: 'object' },
      400: { type: 'object' },
      404: { type: 'object' },
    },
  },
};
