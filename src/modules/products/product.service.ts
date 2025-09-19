import Product, { IProduct } from '../../db/models/Product';
import { 
  CreateProductRequest, 
  UpdateProductRequest, 
  ListProductsQuery, 
  ProductResponse, 
  ListProductsResponse 
} from './product.schemas';
import { Types } from 'mongoose';

export class ProductService {
  async createProduct(productData: CreateProductRequest): Promise<ProductResponse> {
    try {
      // Check for duplicate SKU if provided
      if (productData.sku) {
        const existingProduct = await Product.findOne({ 
          sku: productData.sku.toUpperCase() 
        });
        
        if (existingProduct) {
          throw new Error('Product with this SKU already exists');
        }
      }

      // Create new product
      const product = new Product({
        ...productData,
        sku: productData.sku?.toUpperCase(),
      });

      const savedProduct = await product.save();

      return this.formatProductResponse(savedProduct);
    } catch (error) {
      if (error instanceof Error) {
        if (error.message.includes('E11000') || error.message.includes('duplicate key')) {
          if (error.message.includes('sku')) {
            throw new Error('Product with this SKU already exists');
          }
          throw new Error('Product already exists');
        }
      }
      throw error;
    }
  }

  async getProductById(id: string): Promise<ProductResponse> {
    if (!Types.ObjectId.isValid(id)) {
      throw new Error('Invalid product ID format');
    }

    const product = await Product.findById(id);
    
    if (!product) {
      throw new Error('Product not found');
    }

    return this.formatProductResponse(product);
  }

  async updateProduct(id: string, updateData: UpdateProductRequest): Promise<ProductResponse> {
    if (!Types.ObjectId.isValid(id)) {
      throw new Error('Invalid product ID format');
    }

    // Check if product exists
    const existingProduct = await Product.findById(id);
    if (!existingProduct) {
      throw new Error('Product not found');
    }

    // Check for SKU conflicts if updating SKU
    if (updateData.sku && updateData.sku !== existingProduct.sku) {
      const duplicateProduct = await Product.findOne({ 
        sku: updateData.sku.toUpperCase(),
        _id: { $ne: id }
      });
      
      if (duplicateProduct) {
        throw new Error('Product with this SKU already exists');
      }
    }

    try {
      const updatedProduct = await Product.findByIdAndUpdate(
        id,
        {
          ...updateData,
          sku: updateData.sku?.toUpperCase(),
        },
        { 
          new: true, 
          runValidators: true 
        }
      );

      if (!updatedProduct) {
        throw new Error('Failed to update product');
      }

      return this.formatProductResponse(updatedProduct);
    } catch (error) {
      if (error instanceof Error) {
        if (error.message.includes('E11000') || error.message.includes('duplicate key')) {
          throw new Error('Product with this SKU already exists');
        }
      }
      throw error;
    }
  }

  async deleteProduct(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) {
      throw new Error('Invalid product ID format');
    }

    // Soft delete by setting isActive to false
    const result = await Product.findByIdAndUpdate(
      id,
      { isActive: false },
      { new: true }
    );

    if (!result) {
      throw new Error('Product not found');
    }
  }

  async hardDeleteProduct(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) {
      throw new Error('Invalid product ID format');
    }

    const result = await Product.findByIdAndDelete(id);

    if (!result) {
      throw new Error('Product not found');
    }
  }

  async listProducts(query: ListProductsQuery): Promise<ListProductsResponse> {
    const {
      search,
      page = 1,
      limit = 10,
      active,
      sortBy = 'name',
      sortOrder = 'asc'
    } = query;

    // Build filter query
    const filter: any = {};

    // Active filter
    if (active !== undefined) {
      filter.isActive = active;
    }

    // Search filter
    if (search && search.trim()) {
      const searchTerm = search.trim();
      
      // Try multiple search strategies
      const searchQueries = [];

      // 1. Text search (if text index is available)
      try {
        searchQueries.push({ $text: { $search: searchTerm } });
      } catch (e) {
        // Text index might not be available
      }

      // 2. SKU exact match
      searchQueries.push({ sku: { $regex: searchTerm, $options: 'i' } });

      // 3. Name fuzzy match
      searchQueries.push({ name: { $regex: searchTerm, $options: 'i' } });

      // 4. Description match
      searchQueries.push({ description: { $regex: searchTerm, $options: 'i' } });

      if (searchQueries.length > 0) {
        filter.$or = searchQueries;
      }
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Build sort object
    const sortObj: any = {};
    sortObj[sortBy] = sortOrder === 'asc' ? 1 : -1;

    try {
      // Execute queries in parallel
      const [products, total] = await Promise.all([
        Product.find(filter)
          .sort(sortObj)
          .skip(skip)
          .limit(limit)
          .lean(),
        Product.countDocuments(filter)
      ]);

      // Calculate pagination info
      const totalPages = Math.ceil(total / limit);

      return {
        products: products.map(product => this.formatProductResponse(product)),
        pagination: {
          page,
          limit,
          total,
          pages: totalPages,
        },
      };
    } catch (error) {
      throw new Error(`Failed to fetch products: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async searchProductsByText(searchTerm: string, limit = 20): Promise<ProductResponse[]> {
    if (!searchTerm || searchTerm.trim().length < 2) {
      return [];
    }

    const cleanSearch = searchTerm.trim();

    try {
      // Try text search first
      let products = await Product.find(
        { 
          $text: { $search: cleanSearch },
          isActive: true 
        },
        { score: { $meta: 'textScore' } }
      )
      .sort({ score: { $meta: 'textScore' } })
      .limit(limit)
      .lean();

      // If no results from text search, try regex search
      if (products.length === 0) {
        products = await Product.find({
          $or: [
            { name: { $regex: cleanSearch, $options: 'i' } },
            { sku: { $regex: cleanSearch, $options: 'i' } },
            { description: { $regex: cleanSearch, $options: 'i' } }
          ],
          isActive: true
        })
        .limit(limit)
        .lean();
      }

      return products.map(product => this.formatProductResponse(product));
    } catch (error) {
      // Fallback to basic regex search if text search fails
      const products = await Product.find({
        $or: [
          { name: { $regex: cleanSearch, $options: 'i' } },
          { sku: { $regex: cleanSearch, $options: 'i' } }
        ],
        isActive: true
      })
      .limit(limit)
      .lean();

      return products.map(product => this.formatProductResponse(product));
    }
  }

  async getProductBySku(sku: string): Promise<ProductResponse | null> {
    if (!sku || !sku.trim()) {
      return null;
    }

    const product = await Product.findOne({ 
      sku: sku.trim().toUpperCase(),
      isActive: true 
    }).lean();

    return product ? this.formatProductResponse(product) : null;
  }

  async getActiveProductsCount(): Promise<number> {
    return Product.countDocuments({ isActive: true });
  }

  async getTotalProductsCount(): Promise<number> {
    return Product.countDocuments();
  }

  async getProductStats(): Promise<{
    total: number;
    active: number;
    inactive: number;
    withSku: number;
    withoutSku: number;
    averagePrice: number;
    priceRange: { min: number; max: number };
  }> {
    const [stats] = await Product.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { 
            $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] }
          },
          inactive: { 
            $sum: { $cond: [{ $eq: ['$isActive', false] }, 1, 0] }
          },
          withSku: { 
            $sum: { $cond: [{ $ne: ['$sku', null] }, 1, 0] }
          },
          withoutSku: { 
            $sum: { $cond: [{ $eq: ['$sku', null] }, 1, 0] }
          },
          avgPrice: { $avg: '$basePrice' },
          minPrice: { $min: '$basePrice' },
          maxPrice: { $max: '$basePrice' },
        }
      }
    ]);

    return {
      total: stats?.total || 0,
      active: stats?.active || 0,
      inactive: stats?.inactive || 0,
      withSku: stats?.withSku || 0,
      withoutSku: stats?.withoutSku || 0,
      averagePrice: Math.round((stats?.avgPrice || 0) * 100) / 100,
      priceRange: {
        min: stats?.minPrice || 0,
        max: stats?.maxPrice || 0,
      },
    };
  }

  async bulkUpdateStatus(productIds: string[], isActive: boolean): Promise<number> {
    const objectIds = productIds
      .filter(id => Types.ObjectId.isValid(id))
      .map(id => new Types.ObjectId(id));

    if (objectIds.length === 0) {
      throw new Error('No valid product IDs provided');
    }

    const result = await Product.updateMany(
      { _id: { $in: objectIds } },
      { isActive, updatedAt: new Date() }
    );

    return result.modifiedCount;
  }

  private formatProductResponse(product: any): ProductResponse {
    return {
      _id: product._id.toString(),
      sku: product.sku,
      name: product.name,
      description: product.description,
      unit: product.unit,
      basePrice: product.basePrice,
      gstPercent: product.gstPercent,
      isActive: product.isActive,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }
}
