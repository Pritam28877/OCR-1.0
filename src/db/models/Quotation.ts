import { Schema, model, Document, Types } from 'mongoose';

// Enums
export enum QuotationStatus {
  DRAFT = 'DRAFT',
  FINAL = 'FINAL'
}

export enum DiscountType {
  PERCENT = 'PERCENT',
  FLAT = 'FLAT'
}

export enum LineItemSource {
  OCR = 'OCR',
  MANUAL = 'MANUAL',
  MATCHED = 'MATCHED'
}

// Interfaces
export interface IDiscount {
  type: DiscountType;
  value: number;
}

export interface ICustomer {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
}

export interface ILineItem {
  productId?: Types.ObjectId;
  sku?: string;
  name: string;
  qty: number;
  unit?: string;
  unitPrice: number;
  gstPercent?: number;
  discounts?: IDiscount[];
  subTotal: number;
  taxAmount: number;
  total: number;
  source: LineItemSource;
  confidence?: number;
}

export interface ITotals {
  itemsSubTotal: number;
  totalTax: number;
  grandTotal: number;
}

export interface IOcrMeta {
  filePath: string;
  rawTextPreview?: string;
  provider: string;
  durationMs?: number;
}

export interface IQuotation extends Document {
  status: QuotationStatus;
  customer?: ICustomer;
  lineItems: ILineItem[];
  currency: string;
  notes?: string;
  totals: ITotals;
  ocrMeta?: IOcrMeta;
  createdBy: 'ADMIN';
  createdAt: Date;
  updatedAt: Date;
  
  // Methods
  recomputeTotals(): void;
  addLineItem(item: Partial<ILineItem>): void;
  updateLineItem(index: number, updates: Partial<ILineItem>): void;
  removeLineItem(index: number): void;
  finalize(): void;
}

// Sub-schemas
const discountSchema = new Schema<IDiscount>({
  type: {
    type: String,
    enum: Object.values(DiscountType),
    required: true
  },
  value: {
    type: Number,
    required: true,
    min: [0, 'Discount value cannot be negative'],
    validate: {
      validator: function(this: IDiscount, value: number) {
        if (this.type === DiscountType.PERCENT) {
          return value >= 0 && value <= 100;
        }
        return value >= 0;
      },
      message: 'Invalid discount value'
    }
  }
}, { _id: false });

const customerSchema = new Schema<ICustomer>({
  name: {
    type: String,
    trim: true,
    maxlength: [100, 'Customer name cannot exceed 100 characters']
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    validate: {
      validator: function(email?: string) {
        if (!email) return true;
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      },
      message: 'Please provide a valid email address'
    }
  },
  phone: {
    type: String,
    trim: true,
    validate: {
      validator: function(phone?: string) {
        if (!phone) return true;
        return /^[\+]?[0-9\s\-\(\)]{10,15}$/.test(phone);
      },
      message: 'Please provide a valid phone number'
    }
  },
  address: {
    type: String,
    trim: true,
    maxlength: [500, 'Address cannot exceed 500 characters']
  }
}, { _id: false });

const lineItemSchema = new Schema<ILineItem>({
  productId: {
    type: Schema.Types.ObjectId,
    ref: 'Product',
    sparse: true
  },
  sku: {
    type: String,
    trim: true,
    uppercase: true
  },
  name: {
    type: String,
    required: [true, 'Line item name is required'],
    trim: true,
    maxlength: [200, 'Item name cannot exceed 200 characters']
  },
  qty: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [0, 'Quantity cannot be negative'],
    validate: {
      validator: function(qty: number) {
        return Number.isFinite(qty) && qty >= 0;
      },
      message: 'Quantity must be a valid non-negative number'
    }
  },
  unit: {
    type: String,
    trim: true,
    default: 'unit',
    maxlength: [20, 'Unit cannot exceed 20 characters']
  },
  unitPrice: {
    type: Number,
    required: [true, 'Unit price is required'],
    min: [0, 'Unit price cannot be negative'],
    validate: {
      validator: function(price: number) {
        return Number.isInteger(price * 100);
      },
      message: 'Price can have maximum 2 decimal places'
    }
  },
  gstPercent: {
    type: Number,
    default: 0,
    min: [0, 'GST percentage cannot be negative'],
    max: [100, 'GST percentage cannot exceed 100%']
  },
  discounts: [discountSchema],
  subTotal: {
    type: Number,
    required: true,
    default: 0
  },
  taxAmount: {
    type: Number,
    required: true,
    default: 0
  },
  total: {
    type: Number,
    required: true,
    default: 0
  },
  source: {
    type: String,
    enum: Object.values(LineItemSource),
    required: true,
    default: LineItemSource.MANUAL
  },
  confidence: {
    type: Number,
    min: [0, 'Confidence cannot be negative'],
    max: [1, 'Confidence cannot exceed 1'],
    validate: {
      validator: function(confidence?: number) {
        if (confidence === undefined || confidence === null) return true;
        return confidence >= 0 && confidence <= 1;
      },
      message: 'Confidence must be between 0 and 1'
    }
  }
}, { _id: false });

const totalsSchema = new Schema<ITotals>({
  itemsSubTotal: {
    type: Number,
    required: true,
    default: 0,
    min: [0, 'Items subtotal cannot be negative']
  },
  totalTax: {
    type: Number,
    required: true,
    default: 0,
    min: [0, 'Total tax cannot be negative']
  },
  grandTotal: {
    type: Number,
    required: true,
    default: 0,
    min: [0, 'Grand total cannot be negative']
  }
}, { _id: false });

const ocrMetaSchema = new Schema<IOcrMeta>({
  filePath: {
    type: String,
    required: true,
    trim: true
  },
  rawTextPreview: {
    type: String,
    trim: true,
    maxlength: [1000, 'Raw text preview cannot exceed 1000 characters']
  },
  provider: {
    type: String,
    required: true,
    trim: true
  },
  durationMs: {
    type: Number,
    min: [0, 'Duration cannot be negative']
  }
}, { _id: false });

// Main quotation schema
const quotationSchema = new Schema<IQuotation>(
  {
    status: {
      type: String,
      enum: Object.values(QuotationStatus),
      default: QuotationStatus.DRAFT,
      required: true
    },
    customer: customerSchema,
    lineItems: {
      type: [lineItemSchema],
      required: true,
      default: []
    },
    currency: {
      type: String,
      default: 'INR',
      required: true,
      uppercase: true,
      validate: {
        validator: function(currency: string) {
          const validCurrencies = ['INR', 'USD', 'EUR', 'GBP', 'AUD'];
          return validCurrencies.includes(currency);
        },
        message: 'Unsupported currency'
      }
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [2000, 'Notes cannot exceed 2000 characters']
    },
    totals: {
      type: totalsSchema,
      required: true,
      default: () => ({ itemsSubTotal: 0, totalTax: 0, grandTotal: 0 })
    },
    ocrMeta: ocrMetaSchema,
    createdBy: {
      type: String,
      enum: ['ADMIN'],
      default: 'ADMIN',
      required: true
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: function(doc, ret) {
        delete (ret as any).__v;
        return ret;
      }
    },
    toObject: {
      transform: function(doc, ret) {
        delete (ret as any).__v;
        return ret;
      }
    }
  }
);

// Indexes
quotationSchema.index({ status: 1 });
quotationSchema.index({ createdAt: -1 });
quotationSchema.index({ 'customer.email': 1 });
quotationSchema.index({ createdBy: 1, status: 1 });

// Helper function to round to 2 decimal places
const round = (value: number, decimals = 2): number => {
  return Math.round(value * Math.pow(10, decimals)) / Math.pow(10, decimals);
};

// Helper function to calculate line item totals
const calculateLineItemTotals = (item: ILineItem): { subTotal: number; taxAmount: number; total: number } => {
  let baseAmount = item.qty * item.unitPrice;
  
  // Apply discounts
  if (item.discounts && item.discounts.length > 0) {
    for (const discount of item.discounts) {
      if (discount.type === DiscountType.PERCENT) {
        const discountAmount = (baseAmount * discount.value) / 100;
        baseAmount = Math.max(0, baseAmount - discountAmount);
      } else if (discount.type === DiscountType.FLAT) {
        baseAmount = Math.max(0, baseAmount - discount.value);
      }
    }
  }
  
  const subTotal = round(baseAmount);
  const taxAmount = round(subTotal * ((item.gstPercent || 0) / 100));
  const total = round(subTotal + taxAmount);
  
  return { subTotal, taxAmount, total };
};

// Instance method to recompute totals
quotationSchema.methods.recomputeTotals = function(this: IQuotation): void {
  let itemsSubTotal = 0;
  let totalTax = 0;
  
  // Recalculate each line item and update totals
  for (const item of this.lineItems) {
    const calculatedTotals = calculateLineItemTotals(item);
    item.subTotal = calculatedTotals.subTotal;
    item.taxAmount = calculatedTotals.taxAmount;
    item.total = calculatedTotals.total;
    
    itemsSubTotal += item.subTotal;
    totalTax += item.taxAmount;
  }
  
  // Update quotation totals
  this.totals = {
    itemsSubTotal: round(itemsSubTotal),
    totalTax: round(totalTax),
    grandTotal: round(itemsSubTotal + totalTax)
  };
};

// Instance method to add line item
quotationSchema.methods.addLineItem = function(this: IQuotation, itemData: Partial<ILineItem>): void {
  const newItem: ILineItem = {
    name: itemData.name || '',
    qty: itemData.qty || 0,
    unitPrice: itemData.unitPrice || 0,
    unit: itemData.unit || 'unit',
    gstPercent: itemData.gstPercent || 0,
    discounts: itemData.discounts || [],
    source: itemData.source || LineItemSource.MANUAL,
    subTotal: 0,
    taxAmount: 0,
    total: 0,
    ...(itemData.productId && { productId: itemData.productId }),
    ...(itemData.sku && { sku: itemData.sku }),
    ...(itemData.confidence !== undefined && { confidence: itemData.confidence })
  };
  
  const calculatedTotals = calculateLineItemTotals(newItem);
  newItem.subTotal = calculatedTotals.subTotal;
  newItem.taxAmount = calculatedTotals.taxAmount;
  newItem.total = calculatedTotals.total;
  
  this.lineItems.push(newItem);
  this.recomputeTotals();
};

// Instance method to update line item
quotationSchema.methods.updateLineItem = function(this: IQuotation, index: number, updates: Partial<ILineItem>): void {
  if (index < 0 || index >= this.lineItems.length) {
    throw new Error('Invalid line item index');
  }
  
  const item = this.lineItems[index]!;
  
  // Update fields
  Object.assign(item, updates);
  
  // Recalculate totals for this item
  const calculatedTotals = calculateLineItemTotals(item);
  item.subTotal = calculatedTotals.subTotal;
  item.taxAmount = calculatedTotals.taxAmount;
  item.total = calculatedTotals.total;
  
  this.recomputeTotals();
};

// Instance method to remove line item
quotationSchema.methods.removeLineItem = function(this: IQuotation, index: number): void {
  if (index < 0 || index >= this.lineItems.length) {
    throw new Error('Invalid line item index');
  }
  
  this.lineItems.splice(index, 1);
  this.recomputeTotals();
};

// Instance method to finalize quotation
quotationSchema.methods.finalize = function(this: IQuotation): void {
  if (this.status === QuotationStatus.FINAL) {
    throw new Error('Quotation is already finalized');
  }
  
  if (this.lineItems.length === 0) {
    throw new Error('Cannot finalize quotation with no line items');
  }
  
  this.recomputeTotals();
  this.status = QuotationStatus.FINAL;
};

// Pre-save hook to ensure totals are calculated
quotationSchema.pre('save', function(this: IQuotation, next) {
  this.recomputeTotals();
  next();
});

// Static methods for common queries
quotationSchema.statics.findDrafts = function(page = 1, limit = 10) {
  const skip = (page - 1) * limit;
  return this.find({ status: QuotationStatus.DRAFT })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
};

quotationSchema.statics.findFinal = function(page = 1, limit = 10) {
  const skip = (page - 1) * limit;
  return this.find({ status: QuotationStatus.FINAL })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
};

const Quotation = model<IQuotation>('Quotation', quotationSchema);

export default Quotation;
