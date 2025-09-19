export interface LineTextBlock {
  text: string;
  confidence: number;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  words?: {
    text: string;
    confidence: number;
    boundingBox?: {
      x: number;
      y: number;
      width: number;
      height: number;
    };
  }[];
}

export interface OCRResult {
  rawText: string;
  blocks: LineTextBlock[];
  durationMs: number;
  provider: string;
  confidence: number;
  metadata?: {
    language?: string;
    textOrientation?: number;
    pageCount?: number;
  };
}

export interface OCRProvider {
  readonly name: string;
  
  /**
   * Perform OCR on the given file
   * @param filePath - Path to the image or PDF file
   * @param options - OCR options
   */
  extractText(filePath: string, options?: OCROptions): Promise<OCRResult>;
  
  /**
   * Check if the provider is available and properly configured
   */
  isAvailable(): Promise<boolean>;
}

export interface OCROptions {
  languages?: string[];
  timeout?: number;
  detectOrientation?: boolean;
  enhanceImage?: boolean;
  dpi?: number;
}

export interface ParsedLineItem {
  name?: string;
  sku?: string;
  qty?: number;
  unit?: string;
  unitPrice?: number;
  gstPercent?: number;
  confidence: number;
  rawLine?: string;
}

export interface LineItemParseResult {
  items: ParsedLineItem[];
  summary: {
    totalItems: number;
    highConfidenceItems: number;
    mediumConfidenceItems: number;
    lowConfidenceItems: number;
    averageConfidence: number;
  };
}

export interface MatchResult {
  productId?: string;
  sku?: string;
  name: string;
  matchScore: number;
  matchType: 'EXACT_SKU' | 'FUZZY_NAME' | 'NO_MATCH';
  matchedProduct?: {
    _id: string;
    sku?: string;
    name: string;
    basePrice: number;
    gstPercent: number;
    unit: string;
  };
}
