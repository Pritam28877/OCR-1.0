import { ILineItem, IDiscount, DiscountType, ITotals } from '../../db/models/Quotation';

/**
 * Utility class for quotation total calculations
 */
export class TotalsCalculator {
  /**
   * Round a number to specified decimal places (default 2)
   */
  static round(value: number, decimals = 2): number {
    return Math.round(value * Math.pow(10, decimals)) / Math.pow(10, decimals);
  }

  /**
   * Calculate discounts for a line item
   */
  static calculateDiscounts(baseAmount: number, discounts: IDiscount[]): number {
    let discountAmount = 0;

    for (const discount of discounts) {
      if (discount.type === DiscountType.PERCENT) {
        const percentDiscount = (baseAmount * discount.value) / 100;
        discountAmount += percentDiscount;
      } else if (discount.type === DiscountType.FLAT) {
        discountAmount += discount.value;
      }
    }

    // Ensure discount doesn't exceed base amount
    return Math.min(discountAmount, baseAmount);
  }

  /**
   * Calculate totals for a single line item
   */
  static calculateLineItemTotals(item: ILineItem): {
    subTotal: number;
    taxAmount: number;
    total: number;
  } {
    // Calculate base amount
    let baseAmount = item.qty * item.unitPrice;

    // Apply discounts
    if (item.discounts && item.discounts.length > 0) {
      const discountAmount = this.calculateDiscounts(baseAmount, item.discounts);
      baseAmount = Math.max(0, baseAmount - discountAmount);
    }

    // Calculate subtotal (rounded)
    const subTotal = this.round(baseAmount);

    // Calculate tax amount
    const taxRate = (item.gstPercent || 0) / 100;
    const taxAmount = this.round(subTotal * taxRate);

    // Calculate total
    const total = this.round(subTotal + taxAmount);

    return {
      subTotal,
      taxAmount,
      total,
    };
  }

  /**
   * Calculate totals for an entire quotation
   */
  static calculateQuotationTotals(lineItems: ILineItem[]): ITotals {
    let itemsSubTotal = 0;
    let totalTax = 0;

    // Calculate totals for each line item and accumulate
    for (const item of lineItems) {
      const itemTotals = this.calculateLineItemTotals(item);
      
      // Update the item's totals (mutate the item)
      item.subTotal = itemTotals.subTotal;
      item.taxAmount = itemTotals.taxAmount;
      item.total = itemTotals.total;

      // Accumulate quotation totals
      itemsSubTotal += itemTotals.subTotal;
      totalTax += itemTotals.taxAmount;
    }

    return {
      itemsSubTotal: this.round(itemsSubTotal),
      totalTax: this.round(totalTax),
      grandTotal: this.round(itemsSubTotal + totalTax),
    };
  }

  /**
   * Validate discount values
   */
  static validateDiscount(discount: IDiscount): boolean {
    if (discount.value < 0) {
      return false;
    }

    if (discount.type === DiscountType.PERCENT && discount.value > 100) {
      return false;
    }

    return true;
  }

  /**
   * Validate line item values
   */
  static validateLineItem(item: Partial<ILineItem>): string[] {
    const errors: string[] = [];

    if (item.qty !== undefined && item.qty < 0) {
      errors.push('Quantity cannot be negative');
    }

    if (item.unitPrice !== undefined && item.unitPrice < 0) {
      errors.push('Unit price cannot be negative');
    }

    if (item.gstPercent !== undefined && (item.gstPercent < 0 || item.gstPercent > 100)) {
      errors.push('GST percentage must be between 0 and 100');
    }

    if (item.discounts) {
      for (let i = 0; i < item.discounts.length; i++) {
        const discount = item.discounts[i];
        if (discount && !this.validateDiscount(discount)) {
          errors.push(`Invalid discount at index ${i}`);
        }
      }
    }

    return errors;
  }

  /**
   * Calculate effective unit price after discounts
   */
  static calculateEffectiveUnitPrice(item: ILineItem): number {
    if (item.qty === 0) {
      return 0;
    }

    const totals = this.calculateLineItemTotals(item);
    return this.round(totals.subTotal / item.qty);
  }

  /**
   * Calculate discount percentage for a line item
   */
  static calculateDiscountPercentage(item: ILineItem): number {
    const baseAmount = item.qty * item.unitPrice;
    
    if (baseAmount === 0) {
      return 0;
    }

    const discountAmount = this.calculateDiscounts(baseAmount, item.discounts || []);
    return this.round((discountAmount / baseAmount) * 100);
  }

  /**
   * Format currency value for display
   */
  static formatCurrency(amount: number, currency = 'INR', locale = 'en-IN'): string {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  }

  /**
   * Calculate quotation summary statistics
   */
  static calculateSummaryStats(lineItems: ILineItem[]): {
    totalItems: number;
    totalQuantity: number;
    averageUnitPrice: number;
    highestLineTotal: number;
    lowestLineTotal: number;
    totalDiscountAmount: number;
    effectiveDiscountPercentage: number;
  } {
    if (lineItems.length === 0) {
      return {
        totalItems: 0,
        totalQuantity: 0,
        averageUnitPrice: 0,
        highestLineTotal: 0,
        lowestLineTotal: 0,
        totalDiscountAmount: 0,
        effectiveDiscountPercentage: 0,
      };
    }

    let totalQuantity = 0;
    let totalUnitPriceSum = 0;
    let highestLineTotal = 0;
    let lowestLineTotal = Infinity;
    let totalBaseAmount = 0;
    let totalDiscountAmount = 0;

    for (const item of lineItems) {
      const itemTotals = this.calculateLineItemTotals(item);
      const baseAmount = item.qty * item.unitPrice;
      const discountAmount = this.calculateDiscounts(baseAmount, item.discounts || []);

      totalQuantity += item.qty;
      totalUnitPriceSum += item.unitPrice;
      totalBaseAmount += baseAmount;
      totalDiscountAmount += discountAmount;

      highestLineTotal = Math.max(highestLineTotal, itemTotals.total);
      lowestLineTotal = Math.min(lowestLineTotal, itemTotals.total);
    }

    return {
      totalItems: lineItems.length,
      totalQuantity,
      averageUnitPrice: this.round(totalUnitPriceSum / lineItems.length),
      highestLineTotal,
      lowestLineTotal: lowestLineTotal === Infinity ? 0 : lowestLineTotal,
      totalDiscountAmount: this.round(totalDiscountAmount),
      effectiveDiscountPercentage: totalBaseAmount > 0 ? 
        this.round((totalDiscountAmount / totalBaseAmount) * 100) : 0,
    };
  }
}

// Export commonly used functions as standalone functions
export const {
  round,
  calculateDiscounts,
  calculateLineItemTotals,
  calculateQuotationTotals,
  validateDiscount,
  validateLineItem,
  formatCurrency,
} = TotalsCalculator;
