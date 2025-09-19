import { FastifyRequest, FastifyReply } from 'fastify';
import { OCRService } from './ocr.service';
import { ocrProcessRequestSchema } from '../quotations/quotation.schemas';
import { handleError } from '../../common/errors';
import { appLogger } from '../../common/logger';
import * as fs from 'fs';
import * as path from 'path';

export class OCRController {
  private ocrService: OCRService;

  constructor() {
    this.ocrService = new OCRService();
  }

  // POST /ocr/ingest - Process image/PDF for OCR and create draft quotation
  async ingestFile(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    let uploadedFile: string | null = null;

    try {
      // Handle multipart file upload
      const data = await request.file({
        limits: {
          fileSize: 15 * 1024 * 1024, // 15MB limit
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
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/webp',
        'image/bmp',
        'image/tiff',
        'application/pdf',
      ];

      if (!allowedMimeTypes.includes(data.mimetype)) {
        reply.status(400).send({
          error: {
            code: 'INVALID_FILE_TYPE',
            message: `File type not supported. Allowed types: ${allowedMimeTypes.join(', ')}`,
          },
        });
        return;
      }

      // Parse optional metadata from fields
      let customerInfo;
      let notes;

      // Handle multipart form fields
      const fields = data.fields;
      if (fields) {
        if ('customer' in fields) {
          try {
            customerInfo = JSON.parse((fields.customer as any).value);
          } catch (e) {
            // Invalid JSON, ignore
          }
        }
        if ('notes' in fields) {
          notes = (fields.notes as any).value;
        }
      }

      // Save uploaded file temporarily
      const uploadDir = path.join(process.cwd(), 'uploads', 'ocr');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      const fileName = `ocr_${Date.now()}_${data.filename}`;
      uploadedFile = path.join(uploadDir, fileName);

      const buffer = await data.toBuffer();
      fs.writeFileSync(uploadedFile, buffer);

      appLogger.logFileUpload(data.filename || 'unknown', buffer.length, data.mimetype);

      // Process the file with OCR
      const result = await this.ocrService.processImageForQuotation(uploadedFile, {
        customerInfo,
        notes,
      });

      reply.status(201).send(result);

    } catch (error) {
      appLogger.error('OCR ingestion failed', { error, filename: uploadedFile });
      handleError(error, reply);
    } finally {
      // Clean up uploaded file
      if (uploadedFile && fs.existsSync(uploadedFile)) {
        try {
          fs.unlinkSync(uploadedFile);
        } catch (cleanupError) {
          appLogger.warn('Failed to cleanup uploaded file', { file: uploadedFile, error: cleanupError });
        }
      }
    }
  }

  // POST /ocr/reprocess/:id - Reprocess an existing quotation's OCR data
  async reprocessQuotation(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<void> {
    try {
      const { id } = request.params;
      const result = await this.ocrService.reprocessQuotation(id);

      reply.status(200).send({
        message: 'Quotation reprocessed successfully',
        result,
      });
    } catch (error) {
      handleError(error, reply);
    }
  }

  // GET /ocr/status - Get OCR provider status
  async getStatus(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const status = await this.ocrService.getProviderStatus();

      reply.status(200).send(status);
    } catch (error) {
      handleError(error, reply);
    }
  }

  // POST /ocr/test - Test OCR functionality with a simple image
  async testOCR(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    let uploadedFile: string | null = null;

    try {
      // Handle multipart file upload
      const data = await request.file({
        limits: {
          fileSize: 10 * 1024 * 1024, // 10MB limit for testing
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
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/webp',
        'image/bmp',
        'image/tiff',
        'application/pdf',
      ];

      if (!allowedMimeTypes.includes(data.mimetype)) {
        reply.status(400).send({
          error: {
            code: 'INVALID_FILE_TYPE',
            message: `File type not supported. Allowed types: ${allowedMimeTypes.join(', ')}`,
          },
        });
        return;
      }

      // Save uploaded file temporarily
      const uploadDir = path.join(process.cwd(), 'uploads', 'test');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      const fileName = `test_${Date.now()}_${data.filename}`;
      uploadedFile = path.join(uploadDir, fileName);

      const buffer = await data.toBuffer();
      fs.writeFileSync(uploadedFile, buffer);

      // Get OCR provider and test it directly
      const ocrService = new OCRService();
      const provider = (ocrService as any).provider;

      if (!provider) {
        reply.status(500).send({
          error: {
            code: 'OCR_UNAVAILABLE',
            message: 'OCR provider not available',
          },
        });
        return;
      }

      // Extract text only (no parsing or matching)
      const ocrResult = await provider.extractText(uploadedFile);

      reply.status(200).send({
        message: 'OCR test completed',
        result: {
          provider: ocrResult.provider,
          confidence: ocrResult.confidence,
          durationMs: ocrResult.durationMs,
          textLength: ocrResult.rawText.length,
          blocksCount: ocrResult.blocks.length,
          rawText: ocrResult.rawText.substring(0, 1000), // First 1000 chars
          preview: ocrResult.rawText.substring(0, 200), // First 200 chars
        },
      });

    } catch (error) {
      handleError(error, reply);
    } finally {
      // Clean up uploaded file
      if (uploadedFile && fs.existsSync(uploadedFile)) {
        try {
          fs.unlinkSync(uploadedFile);
        } catch (cleanupError) {
          appLogger.warn('Failed to cleanup test file', { file: uploadedFile, error: cleanupError });
        }
      }
    }
  }
}
