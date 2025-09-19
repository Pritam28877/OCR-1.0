import { ParsedLineItem, LineItemParseResult, OCRResult } from '../providers/types';

export class LineItemParser {
  private readonly qtyPatterns = [
    /(\d+(?:\.\d+)?)\s*(?:x|×|qty|quantity|nos?|pcs?|pieces?)\s*/i,
    /(?:qty|quantity|nos?|pcs?|pieces?)[\s:]*(\d+(?:\.\d+)?)/i,
    /^(\d+(?:\.\d+)?)\s+/,  // Number at start of line
  ];

  private readonly pricePatterns = [
    /(?:rs\.?|₹|inr)\s*(\d+(?:,\d+)*(?:\.\d{1,2})?)/i,
    /(\d+(?:,\d+)*(?:\.\d{1,2})?)\s*(?:rs\.?|₹|inr)/i,
    /(?:price|rate|amount)[\s:]*(?:rs\.?|₹|inr)?\s*(\d+(?:,\d+)*(?:\.\d{1,2})?)/i,
    /(\d+(?:,\d+)*\.\d{2})/,  // Decimal number (likely price)
  ];

  private readonly skuPatterns = [
    /\b([A-Z]{2,}\d+[A-Z\d]*)\b/,  // Alphanumeric SKU
    /\b(\d{4,}[A-Z]+|\d+[A-Z]\d+)\b/,  // Numeric SKU with letters
    /\b([A-Z]+[-_]\d+)\b/,  // SKU with separator
    /(?:sku|code|part\s*no|item\s*no)[\s:]*([A-Z0-9\-_]{3,})/i,
  ];

  private readonly gstPatterns = [
    /(?:gst|tax)[\s:]*(\d{1,2})%/i,
    /(\d{1,2})%\s*(?:gst|tax)/i,
    /@\s*(\d{1,2})%/,  // Common format: @ 18%
  ];

  private readonly unitPatterns = [
    /(?:unit|each|pcs?|nos?|pieces?|kg|gram|litre|meter|sqft|box|pack|bottle|bag|roll|sheet|pair|set|dozen)/i
  ];

  // Common stop words to filter out
  private readonly stopWords = new Set([
    'the', 'and', 'or', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
    'total', 'subtotal', 'amount', 'price', 'rate', 'cost', 'value', 'sum',
    'tax', 'gst', 'vat', 'discount', 'offer', 'sale', 'bill', 'invoice',
    'date', 'time', 'address', 'phone', 'email', 'website', 'thank', 'you'
  ]);

  parse(ocrResult: OCRResult): LineItemParseResult {
    const items: ParsedLineItem[] = [];
    const lines = this.extractLines(ocrResult);

    for (const line of lines) {
      const parsedItem = this.parseLine(line);
      if (parsedItem) {
        items.push(parsedItem);
      }
    }

    return {
      items,
      summary: this.generateSummary(items)
    };
  }

  private extractLines(ocrResult: OCRResult): string[] {
    // Primary approach: use structured blocks if available
    if (ocrResult.blocks && ocrResult.blocks.length > 0) {
      return ocrResult.blocks
        .map(block => block.text.trim())
        .filter(text => text.length > 0);
    }

    // Fallback: split raw text by lines
    return ocrResult.rawText
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 3); // Filter out very short lines
  }

  private parseLine(line: string): ParsedLineItem | null {
    const cleanLine = this.cleanLine(line);
    
    // Skip lines that are likely headers, footers, or non-item lines
    if (this.isNonItemLine(cleanLine)) {
      return null;
    }

    const item: ParsedLineItem = {
      confidence: 0.5,
      rawLine: line
    };

    // Extract various components
    const qty = this.extractQuantity(cleanLine);
    const price = this.extractPrice(cleanLine);
    const sku = this.extractSKU(cleanLine);
    const gst = this.extractGST(cleanLine);
    const unit = this.extractUnit(cleanLine);
    const name = this.extractName(cleanLine, { sku, qty, price, gst, unit });

    // Only create item if we have at least a name and one other component
    const hasValidData = name && (qty !== undefined || price !== undefined || sku);
    
    if (!hasValidData) {
      return null;
    }

    item.name = name;
    if (sku !== undefined) item.sku = sku;
    if (qty !== undefined) item.qty = qty;
    if (price !== undefined) item.unitPrice = price;
    if (gst !== undefined) item.gstPercent = gst;
    if (unit !== undefined) item.unit = unit;

    // Calculate confidence based on how much data we extracted
    item.confidence = this.calculateConfidence(item);

    return item;
  }

  private cleanLine(line: string): string {
    return line
      .trim()
      .replace(/\s+/g, ' ') // Normalize whitespace
      .replace(/[^\w\s.,₹@%-]/g, ' ') // Remove special chars except common ones
      .trim();
  }

  private isNonItemLine(line: string): boolean {
    const lowerLine = line.toLowerCase();
    
    // Skip common header/footer patterns
    const skipPatterns = [
      /^(?:sl\.?\s*no|s\.?\s*no|sr\.?\s*no|item|description|qty|quantity|rate|price|amount|total)/i,
      /^(?:invoice|bill|receipt|estimate|quotation|quote)/i,
      /^(?:date|time|address|phone|email|website)/i,
      /^(?:thank\s*you|regards|signature)/i,
      /^(?:subtotal|total|grand\s*total|net\s*amount)/i,
      /^(?:tax|gst|vat|discount|shipping|delivery)/i,
      /^\d{1,2}\/\d{1,2}\/\d{2,4}/, // Date patterns
      /^[+\-\s]*$/,  // Only symbols or whitespace
      /^\d{1,2}:\d{2}/, // Time patterns
    ];

    return skipPatterns.some(pattern => pattern.test(lowerLine)) || 
           line.length < 3 ||
           /^\W+$/.test(line); // Only non-word characters
  }

  private extractQuantity(line: string): number | undefined {
    for (const pattern of this.qtyPatterns) {
      const match = line.match(pattern);
      if (match && match[1]) {
        const qty = parseFloat(match[1]);
        if (!isNaN(qty) && qty > 0 && qty < 10000) { // Reasonable quantity range
          return qty;
        }
      }
    }
    return undefined;
  }

  private extractPrice(line: string): number | undefined {
    for (const pattern of this.pricePatterns) {
      const match = line.match(pattern);
      if (match && match[1]) {
        const priceStr = match[1].replace(/,/g, ''); // Remove commas
        const price = parseFloat(priceStr);
        if (!isNaN(price) && price > 0 && price < 1000000) { // Reasonable price range
          return price;
        }
      }
    }
    return undefined;
  }

  private extractSKU(line: string): string | undefined {
    for (const pattern of this.skuPatterns) {
      const match = line.match(pattern);
      if (match && match[1]) {
        const sku = match[1].toUpperCase().trim();
        if (sku.length >= 3 && sku.length <= 20) {
          return sku;
        }
      }
    }
    return undefined;
  }

  private extractGST(line: string): number | undefined {
    for (const pattern of this.gstPatterns) {
      const match = line.match(pattern);
      if (match && match[1]) {
        const gst = parseInt(match[1]);
        if (!isNaN(gst) && gst >= 0 && gst <= 30) { // Valid GST range
          return gst;
        }
      }
    }
    return undefined;
  }

  private extractUnit(line: string): string | undefined {
    if (this.unitPatterns[0]) {
      const match = line.match(this.unitPatterns[0]);
      if (match && match[1]) {
        return match[0].toLowerCase();
      }
    }
    return undefined;
  }

  private extractName(line: string, extracted: any): string | undefined {
    let name = line;

    // Remove extracted components from the line to get the name
    if (extracted.sku) {
      name = name.replace(new RegExp(extracted.sku, 'gi'), '').trim();
    }

    if (extracted.qty !== undefined) {
      for (const pattern of this.qtyPatterns) {
        name = name.replace(pattern, '').trim();
      }
    }

    if (extracted.price !== undefined) {
      for (const pattern of this.pricePatterns) {
        name = name.replace(pattern, '').trim();
      }
    }

    if (extracted.gst !== undefined) {
      for (const pattern of this.gstPatterns) {
        name = name.replace(pattern, '').trim();
      }
    }

    if (extracted.unit) {
      name = name.replace(new RegExp(extracted.unit, 'gi'), '').trim();
    }

    // Clean up the remaining text
    name = name
      .replace(/\s+/g, ' ')
      .replace(/^[^\w]+|[^\w]+$/g, '') // Remove leading/trailing non-word chars
      .trim();

    // Filter out stop words and very short names
    const words = name.split(' ').filter(word => 
      word.length > 1 && 
      !this.stopWords.has(word.toLowerCase())
    );

    if (words.length === 0 || name.length < 2) {
      return undefined;
    }

    return words.join(' ');
  }

  private calculateConfidence(item: ParsedLineItem): number {
    let confidence = 0;

    // Base confidence for having a name
    if (item.name && item.name.length >= 3) {
      confidence += 0.3;
    }

    // Boost for having structured data
    if (item.sku) confidence += 0.2;
    if (item.qty !== undefined && item.qty > 0) confidence += 0.15;
    if (item.unitPrice !== undefined && item.unitPrice > 0) confidence += 0.2;
    if (item.gstPercent !== undefined) confidence += 0.1;
    if (item.unit) confidence += 0.05;

    // Penalty for very short names or unrealistic values
    if (item.name && item.name.length < 3) confidence -= 0.2;
    if (item.qty !== undefined && (item.qty <= 0 || item.qty > 1000)) confidence -= 0.1;
    if (item.unitPrice !== undefined && (item.unitPrice <= 0 || item.unitPrice > 100000)) confidence -= 0.1;

    return Math.min(1.0, Math.max(0.1, confidence));
  }

  private generateSummary(items: ParsedLineItem[]) {
    const totalItems = items.length;
    let highConfidenceItems = 0;
    let mediumConfidenceItems = 0;
    let lowConfidenceItems = 0;
    let totalConfidence = 0;

    for (const item of items) {
      totalConfidence += item.confidence;
      
      if (item.confidence >= 0.8) {
        highConfidenceItems++;
      } else if (item.confidence >= 0.5) {
        mediumConfidenceItems++;
      } else {
        lowConfidenceItems++;
      }
    }

    return {
      totalItems,
      highConfidenceItems,
      mediumConfidenceItems,
      lowConfidenceItems,
      averageConfidence: totalItems > 0 ? totalConfidence / totalItems : 0
    };
  }
}
