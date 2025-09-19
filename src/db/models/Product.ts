import { Schema, model, Document } from 'mongoose';

export interface IProduct extends Document {
  sku?: string;
  name: string;
  description?: string;
  unit: string;
  basePrice: number;
  gstPercent: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    sku: {
      type: String,
      trim: true,
      uppercase: true,
      validate: {
        validator: function(sku?: string) {
          if (!sku) return true; // SKU is optional
          return /^[A-Z0-9\-_]{2,20}$/.test(sku);
        },
        message: 'SKU must be 2-20 characters long and contain only uppercase letters, numbers, hyphens, and underscores'
      },
      sparse: true // Allows multiple null values but ensures uniqueness for non-null values
    },
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: [200, 'Product name cannot exceed 200 characters'],
      minlength: [2, 'Product name must be at least 2 characters long']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters']
    },
    unit: {
      type: String,
      trim: true,
      default: 'unit',
      maxlength: [20, 'Unit cannot exceed 20 characters'],
      validate: {
        validator: function(unit: string) {
          // Common units for Indian market
          const validUnits = [
            'unit', 'piece', 'pcs', 'nos', 'each',
            'kg', 'gram', 'litre', 'ml', 'meter', 'cm', 'mm',
            'sqft', 'sqm', 'box', 'pack', 'bottle', 'bag',
            'roll', 'sheet', 'pair', 'set', 'dozen'
          ];
          return validUnits.includes(unit.toLowerCase()) || /^[a-zA-Z]{1,20}$/.test(unit);
        },
        message: 'Invalid unit. Use standard units like kg, pcs, meter, etc.'
      }
    },
    basePrice: {
      type: Number,
      required: [true, 'Base price is required'],
      min: [0, 'Base price cannot be negative'],
      validate: {
        validator: function(price: number) {
          // Check for reasonable decimal places (max 2)
          return Number.isInteger(price * 100);
        },
        message: 'Price can have maximum 2 decimal places'
      }
    },
    gstPercent: {
      type: Number,
      default: 0,
      min: [0, 'GST percentage cannot be negative'],
      max: [100, 'GST percentage cannot exceed 100%'],
      validate: {
        validator: function(gst: number) {
          // Common GST rates in India: 0, 5, 12, 18, 28
          const validGstRates = [0, 5, 12, 18, 28];
          return validGstRates.includes(gst) || (gst >= 0 && gst <= 100);
        },
        message: 'GST percentage should preferably be 0, 5, 12, 18, or 28 (standard Indian GST rates)'
      }
    },
    isActive: {
      type: Boolean,
      default: true,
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
productSchema.index({ sku: 1 }, { unique: true, sparse: true });
productSchema.index({ name: 'text' });
productSchema.index({ isActive: 1 });
productSchema.index({ name: 1, isActive: 1 });
productSchema.index({ basePrice: 1 });
productSchema.index({ gstPercent: 1 });

// Compound index for search optimization
productSchema.index({ 
  name: 'text', 
  description: 'text' 
}, {
  weights: {
    name: 10,
    description: 5
  }
});

// Virtual for calculated price with GST
productSchema.virtual('priceWithGst').get(function(this: IProduct) {
  return Math.round((this.basePrice + (this.basePrice * this.gstPercent / 100)) * 100) / 100;
});

// Instance method to calculate price with custom GST
productSchema.methods.calculatePrice = function(customGstPercent?: number) {
  const gstRate = customGstPercent ?? this.gstPercent;
  const priceWithGst = this.basePrice + (this.basePrice * gstRate / 100);
  return Math.round(priceWithGst * 100) / 100;
};

// Static method for text search
productSchema.statics.searchByText = function(query: string, options: { limit?: number; active?: boolean } = {}) {
  const searchQuery: any = {
    $text: { $search: query }
  };
  
  if (options.active !== undefined) {
    searchQuery.isActive = options.active;
  }
  
  return this.find(searchQuery, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } })
    .limit(options.limit || 50);
};

// Static method for fuzzy name search
productSchema.statics.searchByName = function(name: string, options: { limit?: number; active?: boolean } = {}) {
  const searchQuery: any = {
    name: { $regex: name, $options: 'i' }
  };
  
  if (options.active !== undefined) {
    searchQuery.isActive = options.active;
  }
  
  return this.find(searchQuery).limit(options.limit || 50);
};

const Product = model<IProduct>('Product', productSchema);

export default Product;
