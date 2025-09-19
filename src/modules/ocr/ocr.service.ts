import { appConfig } from '../../config/env';
import { GoogleVisionProvider } from './providers/google-vision.provider';
import { LineItemParser } from './parsing/lineitem.parser';
import { MatchingService } from './parsing/matching.service';
import { OCRProvider, OCRResult, ParsedLineItem, MatchResult, LineItemParseResult } from './providers/types';
import Quotation, { IQuotation, QuotationStatus, LineItemSource } from '../../db/models/Quotation';
import * as fs from 'fs';
import * as path from 'path';

export interface OCRProcessResult {
  quotation: IQuotation;
  ocrResult: OCRResult;
  parseResult: LineItemParseResult;
  matchResults: MatchResult[];
  summary: {
    totalItemsFound: number;
    itemsMatched: number;
    averageConfidence: number;
    processingTimeMs: number;
  };
}

export class OCRService {
  private provider: OCRProvider;
  private parser: LineItemParser;
  private matchingService: MatchingService;

  constructor() {
    this.provider = this.initializeProvider();
    this.parser = new LineItemParser();
    this.matchingService = new MatchingService();
  }

  private initializeProvider(): OCRProvider {
    switch (appConfig.ocr.provider) {
      case 'google_vision':
        return new GoogleVisionProvider();
      case 'local_tesseract':
        throw new Error('Tesseract provider not implemented in this version. Use google_vision instead.');
      default:
        throw new Error(`Unknown OCR provider: ${appConfig.ocr.provider}`);
    }
  }

  async processImageForQuotation(filePath: string, metadata?: { 
    customerInfo?: any; 
    notes?: string 
  }): Promise<OCRProcessResult> {
    const startTime = Date.now();

    try {
      // Step 1: Verify file exists and is readable
      await this.validateFile(filePath);

      // Step 2: Check if OCR provider is available
      const isAvailable = await this.provider.isAvailable();
      if (!isAvailable) {
        throw new Error(`OCR provider ${this.provider.name} is not available. Please check configuration.`);
      }

      // Step 3: Extract text using OCR
      console.log(`Starting OCR processing for file: ${filePath}`);
      const ocrResult = await this.provider.extractText(filePath, {
        languages: appConfig.ocr.languages,
        timeout: appConfig.ocr.timeout
      });

      if (!ocrResult.rawText || ocrResult.rawText.trim().length === 0) {
        throw new Error('No text found in the image/document');
      }

      // Step 4: Parse line items from OCR text
      console.log('Parsing line items from OCR text...');
      const parseResult = this.parser.parse(ocrResult);

      if (parseResult.items.length === 0) {
        console.warn('No line items found in the document');
      }

      // Step 5: Match line items to product catalog
      console.log(`Matching ${parseResult.items.length} line items to product catalog...`);
      const matchResults = await this.matchingService.matchLineItems(parseResult.items);

      // Step 6: Create draft quotation
      console.log('Creating draft quotation...');
      const quotation = await this.createDraftQuotation({
        ocrResult,
        parseResult,
        matchResults,
        filePath,
        ...(metadata && { metadata })
      });

      const processingTimeMs = Date.now() - startTime;

      const result: OCRProcessResult = {
        quotation,
        ocrResult,
        parseResult,
        matchResults,
        summary: {
          totalItemsFound: parseResult.items.length,
          itemsMatched: matchResults.filter(match => match.matchType !== 'NO_MATCH').length,
          averageConfidence: parseResult.summary.averageConfidence,
          processingTimeMs
        }
      };

      console.log(`OCR processing completed in ${processingTimeMs}ms`);
      return result;

    } catch (error) {
      const processingTimeMs = Date.now() - startTime;
      console.error('Error in OCR processing:', error);
      
      // Create a minimal error quotation
      const errorQuotation = await this.createErrorQuotation(filePath, error as Error, processingTimeMs);
      
      return {
        quotation: errorQuotation,
        ocrResult: {
          rawText: '',
          blocks: [],
          durationMs: processingTimeMs,
          provider: this.provider.name,
          confidence: 0
        },
        parseResult: {
          items: [],
          summary: {
            totalItems: 0,
            highConfidenceItems: 0,
            mediumConfidenceItems: 0,
            lowConfidenceItems: 0,
            averageConfidence: 0
          }
        },
        matchResults: [],
        summary: {
          totalItemsFound: 0,
          itemsMatched: 0,
          averageConfidence: 0,
          processingTimeMs
        }
      };
    }
  }

  private async validateFile(filePath: string): Promise<void> {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const stats = fs.statSync(filePath);
    if (stats.size === 0) {
      throw new Error('File is empty');
    }

    if (stats.size > appConfig.upload.maxFileSize) {
      throw new Error(`File size exceeds maximum allowed size of ${appConfig.upload.maxFileSize} bytes`);
    }

    const extension = path.extname(filePath).toLowerCase();
    const mimeType = this.getMimeTypeFromExtension(extension);
    
    if (!appConfig.upload.allowedMimeTypes.includes(mimeType as any)) {
      throw new Error(`File type not supported. Allowed types: ${appConfig.upload.allowedMimeTypes.join(', ')}`);
    }
  }

  private getMimeTypeFromExtension(extension: string): string {
    const mimeTypes: { [key: string]: string } = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.bmp': 'image/bmp',
      '.tiff': 'image/tiff',
      '.tif': 'image/tiff',
      '.pdf': 'application/pdf'
    };

    return mimeTypes[extension] || 'application/octet-stream';
  }

  private async createDraftQuotation(params: {
    ocrResult: OCRResult;
    parseResult: LineItemParseResult;
    matchResults: MatchResult[];
    filePath: string;
    metadata?: { customerInfo?: any; notes?: string };
  }): Promise<IQuotation> {
    const { ocrResult, parseResult, matchResults, filePath, metadata } = params;

    // Create line items for the quotation
    const lineItems = matchResults.map((matchResult, index) => {
      const parsedItem = parseResult.items[index];
      
      return {
        productId: matchResult.productId ? matchResult.productId : undefined,
        sku: matchResult.sku || parsedItem?.sku,
        name: matchResult.name || parsedItem?.name || 'Unknown Item',
        qty: parsedItem?.qty || 1,
        unit: matchResult.matchedProduct?.unit || parsedItem?.unit || 'unit',
        unitPrice: matchResult.matchedProduct?.basePrice || parsedItem?.unitPrice || 0,
        gstPercent: matchResult.matchedProduct?.gstPercent || parsedItem?.gstPercent || 0,
        discounts: [],
        subTotal: 0, // Will be calculated by quotation methods
        taxAmount: 0, // Will be calculated by quotation methods
        total: 0, // Will be calculated by quotation methods
        source: this.determineLineItemSource(matchResult, parsedItem),
        confidence: Math.max(parsedItem?.confidence || 0, matchResult.matchScore)
      };
    });

    // Create the quotation document
    const quotationData = {
      status: QuotationStatus.DRAFT,
      customer: metadata?.customerInfo,
      lineItems,
      currency: 'INR',
      notes: metadata?.notes,
      totals: {
        itemsSubTotal: 0,
        totalTax: 0,
        grandTotal: 0
      },
      ocrMeta: {
        filePath: path.relative(process.cwd(), filePath),
        rawTextPreview: ocrResult.rawText.substring(0, 1000), // First 1000 chars
        provider: ocrResult.provider,
        durationMs: ocrResult.durationMs
      },
      createdBy: 'ADMIN' as const
    };

    const quotation = new Quotation(quotationData);
    
    // The pre-save hook will calculate totals automatically
    await quotation.save();

    return quotation;
  }

  private async createErrorQuotation(filePath: string, error: Error, processingTimeMs: number): Promise<IQuotation> {
    const quotationData = {
      status: QuotationStatus.DRAFT,
      lineItems: [],
      currency: 'INR',
      notes: `OCR processing failed: ${error.message}`,
      totals: {
        itemsSubTotal: 0,
        totalTax: 0,
        grandTotal: 0
      },
      ocrMeta: {
        filePath: path.relative(process.cwd(), filePath),
        rawTextPreview: `Error: ${error.message}`,
        provider: this.provider.name,
        durationMs: processingTimeMs
      },
      createdBy: 'ADMIN' as const
    };

    const quotation = new Quotation(quotationData);
    await quotation.save();

    return quotation;
  }

  private determineLineItemSource(matchResult: MatchResult, parsedItem?: ParsedLineItem): LineItemSource {
    if (matchResult.matchType === 'EXACT_SKU' || matchResult.matchType === 'FUZZY_NAME') {
      return LineItemSource.MATCHED;
    }
    
    if (parsedItem) {
      return LineItemSource.OCR;
    }
    
    return LineItemSource.MANUAL;
  }

  async reprocessQuotation(quotationId: string): Promise<OCRProcessResult> {
    const quotation = await Quotation.findById(quotationId);
    
    if (!quotation) {
      throw new Error('Quotation not found');
    }

    if (!quotation.ocrMeta?.filePath) {
      throw new Error('No OCR metadata found for this quotation');
    }

    const fullFilePath = path.resolve(process.cwd(), quotation.ocrMeta.filePath);
    
    return this.processImageForQuotation(fullFilePath, {
      customerInfo: quotation.customer,
      ...(quotation.notes && { notes: quotation.notes })
    });
  }

  async getProviderStatus(): Promise<{
    name: string;
    available: boolean;
    configuration: any;
  }> {
    const isAvailable = await this.provider.isAvailable();
    
    return {
      name: this.provider.name,
      available: isAvailable,
      configuration: {
        provider: appConfig.ocr.provider,
        languages: appConfig.ocr.languages,
        timeout: appConfig.ocr.timeout
      }
    };
  }
}
