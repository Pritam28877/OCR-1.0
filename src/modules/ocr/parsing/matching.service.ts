import Product, { IProduct } from '../../../db/models/Product';
import { ParsedLineItem, MatchResult } from '../providers/types';

export class MatchingService {
  private readonly exactSkuThreshold = 1.0;
  private readonly fuzzyNameThreshold = 0.88;
  private readonly minNameLength = 3;

  async matchLineItems(parsedItems: ParsedLineItem[]): Promise<MatchResult[]> {
    const results: MatchResult[] = [];
    
    for (const item of parsedItems) {
      const matchResult = await this.matchSingleItem(item);
      results.push(matchResult);
    }

    return results;
  }

  async matchSingleItem(item: ParsedLineItem): Promise<MatchResult> {
    // Step 1: Try exact SKU match (highest priority)
    if (item.sku) {
      const skuMatch = await this.findBySKU(item.sku);
      if (skuMatch) {
        return {
          productId: (skuMatch._id as any).toString(),
          ...(skuMatch.sku && { sku: skuMatch.sku }),
          name: item.name || skuMatch.name,
          matchScore: this.exactSkuThreshold,
          matchType: 'EXACT_SKU',
          matchedProduct: {
            _id: (skuMatch._id as any).toString(),
            ...(skuMatch.sku && { sku: skuMatch.sku }),
            name: skuMatch.name,
            basePrice: skuMatch.basePrice,
            gstPercent: skuMatch.gstPercent,
            unit: skuMatch.unit
          }
        };
      }
    }

    // Step 2: Try fuzzy name matching
    if (item.name && item.name.length >= this.minNameLength) {
      const nameMatches = await this.findByFuzzyName(item.name);
      
      if (nameMatches.length > 0) {
        const bestMatch = nameMatches[0]; // Already sorted by score
        
        if (bestMatch && bestMatch.score >= this.fuzzyNameThreshold) {
          return {
            productId: (bestMatch.product._id as any).toString(),
            ...(bestMatch.product.sku && { sku: bestMatch.product.sku }),
            name: item.name,
            matchScore: bestMatch.score,
            matchType: 'FUZZY_NAME',
            matchedProduct: {
              _id: (bestMatch.product._id as any).toString(),
              ...(bestMatch.product.sku && { sku: bestMatch.product.sku }),
              name: bestMatch.product.name,
              basePrice: bestMatch.product.basePrice,
              gstPercent: bestMatch.product.gstPercent,
              unit: bestMatch.product.unit
            }
          };
        }
      }
    }

    // Step 3: No match found
    return {
      name: item.name || 'Unknown Item',
      matchScore: 0,
      matchType: 'NO_MATCH'
    };
  }

  private async findBySKU(sku: string): Promise<IProduct | null> {
    const cleanSku = sku.trim().toUpperCase();
    
    try {
      return await Product.findOne({ 
        sku: { $regex: new RegExp(`^${this.escapeRegex(cleanSku)}$`, 'i') },
        isActive: true 
      }).exec();
    } catch (error) {
      console.error('Error finding product by SKU:', error);
      return null;
    }
  }

  private async findByFuzzyName(name: string): Promise<Array<{ product: IProduct; score: number }>> {
    const cleanName = this.normalizeName(name);
    
    if (cleanName.length < this.minNameLength) {
      return [];
    }

    try {
      // Get candidates using text search first (faster)
      let candidates: IProduct[] = [];
      
      try {
        candidates = await Product.find({
          $text: { $search: cleanName },
          isActive: true
        }).limit(20).exec();
      } catch (textSearchError) {
        // If text search fails, fallback to regex search
        candidates = await Product.find({
          name: { $regex: cleanName, $options: 'i' },
          isActive: true
        }).limit(20).exec();
      }

      // If no candidates found, try broader regex search
      if (candidates.length === 0) {
        const words = cleanName.split(/\s+/).filter(word => word.length > 2);
        if (words.length > 0) {
          const regexPattern = words.map(word => `(?=.*${this.escapeRegex(word)})`).join('');
          candidates = await Product.find({
            name: { $regex: regexPattern, $options: 'i' },
            isActive: true
          }).limit(20).exec();
        }
      }

      // Calculate similarity scores
      const matches: Array<{ product: IProduct; score: number }> = [];
      
      for (const product of candidates) {
        const score = this.calculateSimilarity(cleanName, this.normalizeName(product.name));
        if (score > 0.3) { // Only include reasonable matches
          matches.push({ product, score });
        }
      }

      // Sort by score (descending), then by active status, then by price (ascending)
      return matches.sort((a, b) => {
        if (Math.abs(a.score - b.score) < 0.01) {
          // If scores are very close, prefer cheaper products
          return a.product.basePrice - b.product.basePrice;
        }
        return b.score - a.score;
      });

    } catch (error) {
      console.error('Error in fuzzy name search:', error);
      return [];
    }
  }

  private normalizeName(name: string): string {
    return name
      .toLowerCase()
      .trim()
      // Remove common stop words
      .replace(/\b(the|and|or|in|on|at|to|for|of|with|by|a|an)\b/g, '')
      // Remove common units and quantities
      .replace(/\b(pcs?|nos?|pieces?|units?|kg|gram|litre|ml|meter|cm|mm|sqft|sqm|box|pack|bottle|bag|roll|sheet|pair|set|dozen)\b/g, '')
      // Normalize whitespace
      .replace(/\s+/g, ' ')
      // Remove special characters
      .replace(/[^\w\s]/g, ' ')
      .trim();
  }

  private calculateSimilarity(str1: string, str2: string): number {
    // Use a combination of Jaro-Winkler and normalized Levenshtein
    const jaroWinklerScore = this.jaroWinkler(str1, str2);
    const normalizedLevenshteinScore = this.normalizedLevenshtein(str1, str2);
    
    // Take the maximum of both scores
    return Math.max(jaroWinklerScore, normalizedLevenshteinScore);
  }

  private jaroWinkler(s1: string, s2: string): number {
    if (s1 === s2) return 1;
    if (s1.length === 0 || s2.length === 0) return 0;

    const jaro = this.jaro(s1, s2);
    
    if (jaro < 0.7) return jaro;

    // Calculate common prefix length (up to 4 characters)
    let prefix = 0;
    const maxPrefix = Math.min(4, Math.min(s1.length, s2.length));
    
    for (let i = 0; i < maxPrefix && s1[i] === s2[i]; i++) {
      prefix++;
    }

    return jaro + (0.1 * prefix * (1 - jaro));
  }

  private jaro(s1: string, s2: string): number {
    const len1 = s1.length;
    const len2 = s2.length;
    
    if (len1 === 0 || len2 === 0) return 0;
    if (s1 === s2) return 1;

    const matchWindow = Math.floor(Math.max(len1, len2) / 2) - 1;
    if (matchWindow < 0) return 0;

    const matches1 = new Array(len1).fill(false);
    const matches2 = new Array(len2).fill(false);

    let matches = 0;
    let transpositions = 0;

    // Find matches
    for (let i = 0; i < len1; i++) {
      const start = Math.max(0, i - matchWindow);
      const end = Math.min(i + matchWindow + 1, len2);

      for (let j = start; j < end; j++) {
        if (matches2[j] || s1[i] !== s2[j]) continue;
        matches1[i] = true;
        matches2[j] = true;
        matches++;
        break;
      }
    }

    if (matches === 0) return 0;

    // Find transpositions
    let k = 0;
    for (let i = 0; i < len1; i++) {
      if (!matches1[i]) continue;
      while (!matches2[k]) k++;
      if (s1[i] !== s2[k]) transpositions++;
      k++;
    }

    return (matches / len1 + matches / len2 + (matches - transpositions / 2) / matches) / 3;
  }

  private normalizedLevenshtein(s1: string, s2: string): number {
    const distance = this.levenshteinDistance(s1, s2);
    const maxLength = Math.max(s1.length, s2.length);
    
    if (maxLength === 0) return 1;
    
    return 1 - (distance / maxLength);
  }

  private levenshteinDistance(s1: string, s2: string): number {
    const len1 = s1.length;
    const len2 = s2.length;

    if (len1 === 0) return len2;
    if (len2 === 0) return len1;

    const matrix: number[][] = Array(len1 + 1).fill(null).map(() => Array(len2 + 1).fill(0));

    // Initialize first row and column
    for (let i = 0; i <= len1; i++) {
      matrix[i]![0] = i;
    }
    for (let j = 0; j <= len2; j++) {
      matrix[0]![j] = j;
    }

    // Fill the matrix
    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        matrix[i]![j] = Math.min(
          matrix[i - 1]![j]! + 1,     // deletion
          matrix[i]![j - 1]! + 1,     // insertion
          matrix[i - 1]![j - 1]! + cost // substitution
        );
      }
    }

    return matrix[len1]![len2]!;
  }

  private escapeRegex(string: string): string {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
