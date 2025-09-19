import { ImageAnnotatorClient } from '@google-cloud/vision';
import { appConfig } from '../../../config/env';
import { OCRProvider, OCRResult, OCROptions, LineTextBlock } from './types';
import * as fs from 'fs';
import * as path from 'path';

export class GoogleVisionProvider implements OCRProvider {
  readonly name = 'google_vision';
  private client!: ImageAnnotatorClient;
  private isInitialized = false;

  constructor() {
    this.initializeClient();
  }

  private initializeClient(): void {
    try {
      const clientConfig: any = {};

      // Set project ID if provided
      if (appConfig.googleCloud.projectId) {
        clientConfig.projectId = appConfig.googleCloud.projectId;
      }

      // Set key file path if provided
      if (appConfig.googleCloud.keyFilename && fs.existsSync(appConfig.googleCloud.keyFilename)) {
        clientConfig.keyFilename = appConfig.googleCloud.keyFilename;
      }

      this.client = new ImageAnnotatorClient(clientConfig);
      this.isInitialized = true;
    } catch (error) {
      console.error('Failed to initialize Google Vision client:', error);
      this.isInitialized = false;
    }
  }

  async isAvailable(): Promise<boolean> {
    if (!this.isInitialized) {
      return false;
    }

    try {
      // Try to make a simple API call to check if the client is working
      // We'll create a minimal test by checking if the client can be used
      await this.client.getProjectId();
      return true;
    } catch (error) {
      console.error('Google Vision API is not available:', error);
      return false;
    }
  }

  async extractText(filePath: string, options: OCROptions = {}): Promise<OCRResult> {
    const startTime = Date.now();

    if (!this.isInitialized) {
      throw new Error('Google Vision client is not initialized');
    }

    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    try {
      const fileExtension = path.extname(filePath).toLowerCase();
      
      // Handle different file types
      let result;
      if (fileExtension === '.pdf') {
        result = await this.extractFromPDF(filePath, options);
      } else {
        result = await this.extractFromImage(filePath, options);
      }

      const durationMs = Date.now() - startTime;
      
      return {
        ...result,
        durationMs,
        provider: this.name
      };

    } catch (error) {
      const durationMs = Date.now() - startTime;
      console.error('Error in Google Vision OCR:', error);
      
      // Return empty result with error info
      return {
        rawText: '',
        blocks: [],
        durationMs,
        provider: this.name,
        confidence: 0,
        metadata: {} as any
      };
    }
  }

  private async extractFromImage(filePath: string, options: OCROptions): Promise<Omit<OCRResult, 'durationMs' | 'provider'>> {
    // Read the image file
    const image = fs.readFileSync(filePath);

    // Prepare the request
    const request: any = {
      image: { content: image.toString('base64') },
      features: [
        { type: 'DOCUMENT_TEXT_DETECTION' }, // Best for document OCR
        { type: 'TEXT_DETECTION' } // Fallback for general text
      ],
      imageContext: {}
    };

    // Set language hints if provided
    if (options.languages && options.languages.length > 0) {
      request.imageContext.languageHints = options.languages;
    }

    // Perform OCR
    const [response] = await this.client.annotateImage(request);

    return this.processVisionResponse(response);
  }

  private async extractFromPDF(filePath: string, options: OCROptions): Promise<Omit<OCRResult, 'durationMs' | 'provider'>> {
    // Read the PDF file
    const pdfBuffer = fs.readFileSync(filePath);

    // For PDF files, we use asyncBatchAnnotateFiles for better handling
    const request: any = {
      requests: [{
        inputConfig: {
          content: pdfBuffer.toString('base64'),
          mimeType: 'application/pdf'
        },
        features: [
          { type: 'DOCUMENT_TEXT_DETECTION' }
        ],
        outputConfig: {
          batchSize: 1, // Process one page at a time
          gcsDestination: undefined // We'll get results directly
        }
      }]
    };

    // Set language hints if provided
    if (options.languages && options.languages.length > 0) {
      request.requests[0].imageContext = {
        languageHints: options.languages
      };
    }

    try {
      // For PDFs, we'll use the synchronous batch annotate files method
      const [response] = await this.client.batchAnnotateFiles(request);
      
      if (response.responses && response.responses.length > 0) {
        // Combine results from all pages
        let combinedText = '';
        const allBlocks: LineTextBlock[] = [];
        let totalConfidence = 0;
        let pageCount = 0;

        for (const fileResponse of response.responses) {
          if (fileResponse.responses) {
            for (const pageResponse of fileResponse.responses) {
              const pageResult = this.processVisionResponse(pageResponse);
              combinedText += pageResult.rawText + '\n\n';
              allBlocks.push(...pageResult.blocks);
              totalConfidence += pageResult.confidence;
              pageCount++;
            }
          }
        }

        return {
          rawText: combinedText.trim(),
          blocks: allBlocks,
          confidence: pageCount > 0 ? totalConfidence / pageCount : 0,
          metadata: {
            pageCount
          }
        };
      }

      // Fallback: treat PDF as image for simpler processing
      return await this.extractFromImage(filePath, options);

    } catch (pdfError) {
      console.warn('PDF processing failed, falling back to image processing:', pdfError);
      // Fallback to image processing
      return await this.extractFromImage(filePath, options);
    }
  }

  private processVisionResponse(response: any): Omit<OCRResult, 'durationMs' | 'provider'> {
    const blocks: LineTextBlock[] = [];
    let rawText = '';
    let confidence = 0;

    // Process document-level text detection (preferred)
    if (response.fullTextAnnotation) {
      rawText = response.fullTextAnnotation.text || '';
      
      // Extract blocks with better structure
      if (response.fullTextAnnotation.pages) {
        for (const page of response.fullTextAnnotation.pages) {
          if (page.blocks) {
            for (const block of page.blocks) {
              const blockText = this.extractTextFromBlock(block);
              if (blockText.trim()) {
                const boundingBox = this.extractBoundingBox(block.boundingBox);
                blocks.push({
                  text: blockText.trim(),
                  confidence: this.calculateBlockConfidence(block),
                  ...(boundingBox && { boundingBox })
                });
              }
            }
          }
        }
      }

      // Calculate overall confidence
      confidence = this.calculateOverallConfidence(response.fullTextAnnotation);

    } 
    // Fallback to basic text annotations
    else if (response.textAnnotations && response.textAnnotations.length > 0) {
      rawText = response.textAnnotations[0].description || '';
      
      // Create blocks from individual text annotations
      for (let i = 1; i < response.textAnnotations.length; i++) {
        const annotation = response.textAnnotations[i];
        if (annotation.description && annotation.description.trim()) {
          const boundingBox = this.extractBoundingBox(annotation.boundingPoly);
          blocks.push({
            text: annotation.description.trim(),
            confidence: 0.8, // Default confidence for basic annotations
            ...(boundingBox && { boundingBox })
          });
        }
      }

      confidence = 0.8; // Default confidence for basic text detection
    }

    // If no blocks were created but we have raw text, create a single block
    if (blocks.length === 0 && rawText.trim()) {
      blocks.push({
        text: rawText.trim(),
        confidence: confidence || 0.5
      });
    }

    return {
      rawText: rawText.trim(),
      blocks,
      confidence: confidence || 0,
      metadata: {
        language: response.fullTextAnnotation?.pages?.[0]?.property?.detectedLanguages?.[0]?.languageCode
      }
    };
  }

  private extractTextFromBlock(block: any): string {
    if (!block.paragraphs) return '';
    
    let blockText = '';
    for (const paragraph of block.paragraphs) {
      if (paragraph.words) {
        const paragraphText = paragraph.words
          .map((word: any) => this.extractTextFromWord(word))
          .filter((text: string) => text.trim())
          .join(' ');
        
        if (paragraphText.trim()) {
          blockText += paragraphText + '\n';
        }
      }
    }
    return blockText;
  }

  private extractTextFromWord(word: any): string {
    if (!word.symbols) return '';
    
    return word.symbols
      .map((symbol: any) => symbol.text || '')
      .join('');
  }

  private calculateBlockConfidence(block: any): number {
    if (!block.paragraphs) return 0.5;
    
    let totalConfidence = 0;
    let symbolCount = 0;

    for (const paragraph of block.paragraphs) {
      if (paragraph.words) {
        for (const word of paragraph.words) {
          if (word.symbols) {
            for (const symbol of word.symbols) {
              if (symbol.confidence !== undefined) {
                totalConfidence += symbol.confidence;
                symbolCount++;
              }
            }
          }
        }
      }
    }

    return symbolCount > 0 ? totalConfidence / symbolCount : 0.5;
  }

  private calculateOverallConfidence(fullTextAnnotation: any): number {
    if (!fullTextAnnotation.pages) return 0.5;

    let totalConfidence = 0;
    let symbolCount = 0;

    for (const page of fullTextAnnotation.pages) {
      if (page.blocks) {
        for (const block of page.blocks) {
          totalConfidence += this.calculateBlockConfidence(block);
          symbolCount++;
        }
      }
    }

    return symbolCount > 0 ? totalConfidence / symbolCount : 0.5;
  }

  private extractBoundingBox(boundingPoly: any): { x: number; y: number; width: number; height: number } | undefined {
    if (!boundingPoly?.vertices || boundingPoly.vertices.length < 4) {
      return undefined;
    }

    const vertices = boundingPoly.vertices;
    const x = Math.min(...vertices.map((v: any) => v.x || 0));
    const y = Math.min(...vertices.map((v: any) => v.y || 0));
    const maxX = Math.max(...vertices.map((v: any) => v.x || 0));
    const maxY = Math.max(...vertices.map((v: any) => v.y || 0));

    return {
      x,
      y,
      width: maxX - x,
      height: maxY - y
    };
  }
}
