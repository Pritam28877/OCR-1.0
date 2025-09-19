import { FastifyRequest, FastifyReply } from 'fastify';
import { ProductService } from './product.service';
import { ExcelService } from './excel.service';
import { 
  createProductSchema, 
  updateProductSchema, 
  listProductsSchema,
  CreateProductRequest,
  UpdateProductRequest,
  ListProductsQuery 
} from './product.schemas';
import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';

export class ProductController {
  private productService: ProductService;
  private excelService: ExcelService;

  constructor() {
    this.productService = new ProductService();
    this.excelService = new ExcelService();
  }

  // POST /products
  async createProduct(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const productData = createProductSchema.parse(request.body);
      const product = await this.productService.createProduct(productData);

      reply.status(201).send(product);
    } catch (error) {
      this.handleError(error, reply);
    }
  }

  // GET /products
  async listProducts(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const query = listProductsSchema.parse(request.query);
      const result = await this.productService.listProducts(query);

      reply.status(200).send(result);
    } catch (error) {
      this.handleError(error, reply);
    }
  }

  // GET /products/:id
  async getProduct(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      const product = await this.productService.getProductById(id);

      reply.status(200).send(product);
    } catch (error) {
      this.handleError(error, reply);
    }
  }

  // PATCH /products/:id
  async updateProduct(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      const updateData = updateProductSchema.parse(request.body);
      
      const product = await this.productService.updateProduct(id, updateData);

      reply.status(200).send(product);
    } catch (error) {
      this.handleError(error, reply);
    }
  }

  // DELETE /products/:id
  async deleteProduct(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      await this.productService.deleteProduct(id);

      reply.status(200).send({
        message: 'Product deactivated successfully',
      });
    } catch (error) {
      this.handleError(error, reply);
    }
  }

  // GET /products/search
  async searchProducts(request: FastifyRequest<{ Querystring: { q: string; limit?: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const searchSchema = z.object({
        q: z.string().min(1, 'Search query is required'),
        limit: z.string().transform(val => parseInt(val, 10)).pipe(z.number().int().min(1).max(50)).default('20').optional(),
      });

      const { q, limit = 20 } = searchSchema.parse(request.query);
      const products = await this.productService.searchProductsByText(q, limit);

      reply.status(200).send({ products });
    } catch (error) {
      this.handleError(error, reply);
    }
  }

  // GET /products/stats
  async getProductStats(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const stats = await this.productService.getProductStats();

      reply.status(200).send(stats);
    } catch (error) {
      this.handleError(error, reply);
    }
  }

  // POST /products/bulk/status
  async bulkUpdateStatus(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const bulkUpdateSchema = z.object({
        productIds: z.array(z.string()).min(1, 'At least one product ID is required'),
        isActive: z.boolean(),
      });

      const { productIds, isActive } = bulkUpdateSchema.parse(request.body);
      const updated = await this.productService.bulkUpdateStatus(productIds, isActive);

      reply.status(200).send({
        message: `${updated} products updated successfully`,
        updated,
      });
    } catch (error) {
      this.handleError(error, reply);
    }
  }

  // POST /products/import/excel
  async importExcel(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    let uploadedFile: string | null = null;

    try {
      // Handle multipart file upload
      const data = await request.file({
        limits: {
          fileSize: 10 * 1024 * 1024, // 10MB limit
        },
      });

      if (!data) {
        reply.status(400).send({
          error: {
            code: 'NO_FILE',
            message: 'No file uploaded',
          },
        });
        return;
      }

      // Validate file type
      const allowedMimeTypes = [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
        'application/vnd.ms-excel', // .xls
      ];

      if (!allowedMimeTypes.includes(data.mimetype)) {
        reply.status(400).send({
          error: {
            code: 'INVALID_FILE_TYPE',
            message: 'Only Excel files (.xlsx, .xls) are allowed',
          },
        });
        return;
      }

      // Save uploaded file temporarily
      const uploadDir = path.join(process.cwd(), 'uploads', 'temp');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      const fileName = `import_${Date.now()}_${data.filename}`;
      uploadedFile = path.join(uploadDir, fileName);

      const buffer = await data.toBuffer();
      fs.writeFileSync(uploadedFile, buffer);

      // Process the Excel file
      const result = await this.excelService.importFromExcel(uploadedFile);

      reply.status(200).send(result);

    } catch (error) {
      this.handleError(error, reply);
    } finally {
      // Clean up uploaded file
      if (uploadedFile) {
        ExcelService.cleanupFile(uploadedFile);
      }
    }
  }

  // GET /products/export/excel
  async exportExcel(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const buffer = await this.excelService.exportToExcel();
      
      const fileName = `products_export_${new Date().toISOString().split('T')[0]}.xlsx`;

      reply
        .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .header('Content-Disposition', `attachment; filename="${fileName}"`)
        .send(buffer);

    } catch (error) {
      this.handleError(error, reply);
    }
  }

  // GET /products/import/template
  async downloadTemplate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const buffer = this.excelService.generateSampleExcel();
      
      const fileName = 'products_import_template.xlsx';

      reply
        .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .header('Content-Disposition', `attachment; filename="${fileName}"`)
        .send(buffer);

    } catch (error) {
      this.handleError(error, reply);
    }
  }

  private handleError(error: unknown, reply: FastifyReply): void {
    console.error('Product controller error:', error);

    if (error instanceof z.ZodError) {
      reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request data',
          details: error.errors.map(err => ({
            field: err.path.join('.'),
            message: err.message,
          })),
        },
      });
      return;
    }

    if (error instanceof Error) {
      // Handle specific business logic errors
      if (error.message === 'Product not found') {
        reply.status(404).send({
          error: {
            code: 'PRODUCT_NOT_FOUND',
            message: 'Product not found',
          },
        });
        return;
      }

      if (error.message.includes('already exists')) {
        reply.status(409).send({
          error: {
            code: 'PRODUCT_EXISTS',
            message: error.message,
          },
        });
        return;
      }

      if (error.message.includes('Invalid product ID format')) {
        reply.status(400).send({
          error: {
            code: 'INVALID_ID',
            message: 'Invalid product ID format',
          },
        });
        return;
      }

      // Handle file upload errors
      if (error.message.includes('File too large')) {
        reply.status(413).send({
          error: {
            code: 'FILE_TOO_LARGE',
            message: 'File size exceeds 10MB limit',
          },
        });
        return;
      }

      if (error.message.includes('Excel') || error.message.includes('import')) {
        reply.status(400).send({
          error: {
            code: 'IMPORT_ERROR',
            message: error.message,
          },
        });
        return;
      }
    }

    // Generic server error
    reply.status(500).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  }
}
