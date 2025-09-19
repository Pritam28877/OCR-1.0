import { z } from 'zod';

// Create product schema
export const createProductSchema = z.object({
  sku: z.string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9\-_]{2,20}$/, 'SKU must be 2-20 characters long and contain only uppercase letters, numbers, hyphens, and underscores')
    .optional(),
  name: z.string()
    .trim()
    .min(2, 'Product name must be at least 2 characters long')
    .max(200, 'Product name cannot exceed 200 characters'),
  description: z.string()
    .trim()
    .max(1000, 'Description cannot exceed 1000 characters')
    .optional(),
  unit: z.string()
    .trim()
    .max(20, 'Unit cannot exceed 20 characters')
    .default('unit')
    .optional(),
  basePrice: z.number()
    .min(0, 'Base price cannot be negative')
    .transform(val => Math.round(val * 100) / 100), // Round to 2 decimal places
  gstPercent: z.number()
    .min(0, 'GST percentage cannot be negative')
    .max(100, 'GST percentage cannot exceed 100%')
    .default(0)
    .optional(),
  isActive: z.boolean()
    .default(true)
    .optional(),
});

export type CreateProductRequest = z.infer<typeof createProductSchema>;

// Update product schema (all fields optional)
export const updateProductSchema = createProductSchema.partial();
export type UpdateProductRequest = z.infer<typeof updateProductSchema>;

// Query parameters for listing products
export const listProductsSchema = z.object({
  search: z.string().trim().optional(),
  page: z.string().transform(val => parseInt(val, 10)).pipe(z.number().int().min(1)).default('1').optional(),
  limit: z.string().transform(val => parseInt(val, 10)).pipe(z.number().int().min(1).max(100)).default('10').optional(),
  active: z.string().transform(val => val === 'true').pipe(z.boolean()).optional(),
  sortBy: z.enum(['name', 'basePrice', 'gstPercent', 'createdAt', 'updatedAt']).default('name').optional(),
  sortOrder: z.enum(['asc', 'desc']).default('asc').optional(),
});

export type ListProductsQuery = z.infer<typeof listProductsSchema>;

// Product response schema
export const productResponseSchema = z.object({
  _id: z.string(),
  sku: z.string().optional(),
  name: z.string(),
  description: z.string().optional(),
  unit: z.string(),
  basePrice: z.number(),
  gstPercent: z.number(),
  isActive: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type ProductResponse = z.infer<typeof productResponseSchema>;

// Pagination response schema
export const paginationSchema = z.object({
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  pages: z.number(),
});

export type PaginationResponse = z.infer<typeof paginationSchema>;

// List products response schema
export const listProductsResponseSchema = z.object({
  products: z.array(productResponseSchema),
  pagination: paginationSchema,
});

export type ListProductsResponse = z.infer<typeof listProductsResponseSchema>;

// Excel import row schema
export const excelImportRowSchema = z.object({
  sku: z.string().trim().toUpperCase().optional().or(z.literal('')),
  name: z.string().trim().min(1, 'Product name is required'),
  description: z.string().trim().optional().or(z.literal('')),
  unit: z.string().trim().default('unit').optional().or(z.literal('')),
  basePrice: z.union([
    z.number(),
    z.string().transform(val => {
      const num = parseFloat(val.replace(/[,\s₹]/g, ''));
      if (isNaN(num)) throw new Error('Invalid price format');
      return num;
    })
  ]).pipe(z.number().min(0, 'Base price cannot be negative')),
  gstPercent: z.union([
    z.number(),
    z.string().transform(val => {
      const num = parseFloat(val.replace(/[%\s]/g, ''));
      if (isNaN(num)) return 0;
      return num;
    })
  ]).pipe(z.number().min(0).max(100)).default(0).optional(),
  isActive: z.union([
    z.boolean(),
    z.string().transform(val => {
      const lower = val.toLowerCase().trim();
      return ['true', '1', 'yes', 'y', 'active'].includes(lower);
    })
  ]).pipe(z.boolean()).default(true).optional(),
});

export type ExcelImportRow = z.infer<typeof excelImportRowSchema>;

// Excel import result schema
export const excelImportResultSchema = z.object({
  summary: z.object({
    created: z.number(),
    updated: z.number(),
    skipped: z.number(),
    total: z.number(),
  }),
  errors: z.array(z.object({
    row: z.number(),
    reason: z.string(),
    data: z.record(z.any()).optional(),
  })),
  details: z.array(z.object({
    row: z.number(),
    action: z.enum(['created', 'updated', 'skipped']),
    product: z.object({
      sku: z.string().optional(),
      name: z.string(),
    }),
    reason: z.string().optional(),
  })),
});

export type ExcelImportResult = z.infer<typeof excelImportResultSchema>;

// Error response schema
export const productErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.object({
      field: z.string(),
      message: z.string(),
    })).optional(),
  }),
});

export type ProductError = z.infer<typeof productErrorSchema>;

// Fastify schema definitions for auto-documentation
export const fastifyProductSchemas = {
  create: {
    body: {
      type: 'object',
      required: ['name', 'basePrice'],
      properties: {
        sku: {
          type: 'string',
          pattern: '^[A-Z0-9\\-_]{2,20}$',
          description: 'Product SKU (optional, unique)',
        },
        name: {
          type: 'string',
          minLength: 2,
          maxLength: 200,
          description: 'Product name',
        },
        description: {
          type: 'string',
          maxLength: 1000,
          description: 'Product description',
        },
        unit: {
          type: 'string',
          maxLength: 20,
          default: 'unit',
          description: 'Unit of measurement',
        },
        basePrice: {
          type: 'number',
          minimum: 0,
          description: 'Base price (without tax)',
        },
        gstPercent: {
          type: 'number',
          minimum: 0,
          maximum: 100,
          default: 0,
          description: 'GST percentage',
        },
        isActive: {
          type: 'boolean',
          default: true,
          description: 'Whether the product is active',
        },
      },
    },
    response: {
      201: {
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

  list: {
    querystring: {
      type: 'object',
      properties: {
        search: { type: 'string', description: 'Search term' },
        page: { type: 'integer', minimum: 1, default: 1 },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
        active: { type: 'boolean', description: 'Filter by active status' },
        sortBy: { 
          type: 'string', 
          enum: ['name', 'basePrice', 'gstPercent', 'createdAt', 'updatedAt'],
          default: 'name' 
        },
        sortOrder: { type: 'string', enum: ['asc', 'desc'], default: 'asc' },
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
      properties: {
        id: { type: 'string', description: 'Product ID' },
      },
      required: ['id'],
    },
    response: {
      200: {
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
      properties: {
        id: { type: 'string', description: 'Product ID' },
      },
      required: ['id'],
    },
    body: {
      type: 'object',
      properties: {
        sku: {
          type: 'string',
          pattern: '^[A-Z0-9\\-_]{2,20}$',
          description: 'Product SKU',
        },
        name: {
          type: 'string',
          minLength: 2,
          maxLength: 200,
          description: 'Product name',
        },
        description: {
          type: 'string',
          maxLength: 1000,
          description: 'Product description',
        },
        unit: {
          type: 'string',
          maxLength: 20,
          description: 'Unit of measurement',
        },
        basePrice: {
          type: 'number',
          minimum: 0,
          description: 'Base price (without tax)',
        },
        gstPercent: {
          type: 'number',
          minimum: 0,
          maximum: 100,
          description: 'GST percentage',
        },
        isActive: {
          type: 'boolean',
          description: 'Whether the product is active',
        },
      },
    },
    response: {
      200: {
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

  delete: {
    params: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Product ID' },
      },
      required: ['id'],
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
};
