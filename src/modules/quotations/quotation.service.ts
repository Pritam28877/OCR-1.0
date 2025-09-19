import Quotation, { IQuotation, QuotationStatus, ILineItem } from '../../db/models/Quotation';
import Product from '../../db/models/Product';
import { 
  CreateQuotationRequest, 
  UpdateQuotationRequest, 
  ListQuotationsQuery, 
  QuotationResponse, 
  ListQuotationsResponse,
  LineItemRequest 
} from './quotation.schemas';
import { Types } from 'mongoose';
import { PaginationHelper } from '../../common/pagination';
import { NotFoundError, BadRequestError, ConflictError } from '../../common/errors';
import { appLogger } from '../../common/logger';

export class QuotationService {
  async createQuotation(quotationData: CreateQuotationRequest): Promise<QuotationResponse> {
    try {
      // Validate and populate product references for line items
      const processedLineItems = await this.processLineItems(quotationData.lineItems || []);

      const quotation = new Quotation({
        status: QuotationStatus.DRAFT,
        customer: quotationData.customer,
        lineItems: processedLineItems,
        currency: quotationData.currency || 'INR',
        notes: quotationData.notes,
        totals: {
          itemsSubTotal: 0,
          totalTax: 0,
          grandTotal: 0,
        },
        createdBy: 'ADMIN',
      });

      // Totals will be calculated by the pre-save hook
      const savedQuotation = await quotation.save();

      appLogger.logQuotationActivity('created', (savedQuotation._id as any).toString(), savedQuotation.lineItems.length);

      return this.formatQuotationResponse(savedQuotation);
    } catch (error) {
      appLogger.error('Failed to create quotation', { error, quotationData });
      throw error;
    }
  }

  async getQuotationById(id: string): Promise<QuotationResponse> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid quotation ID format');
    }

    const quotation = await Quotation.findById(id)
      .populate('lineItems.productId', 'sku name basePrice gstPercent unit')
      .lean();

    if (!quotation) {
      throw new NotFoundError('Quotation');
    }

    appLogger.info('Quotation retrieved', { quotationId: id });

    return this.formatQuotationResponse(quotation);
  }

  async updateQuotation(id: string, updateData: UpdateQuotationRequest): Promise<QuotationResponse> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid quotation ID format');
    }

    const quotation = await Quotation.findById(id);
    
    if (!quotation) {
      throw new NotFoundError('Quotation');
    }

    // Check if quotation can be updated
    if (quotation.status === QuotationStatus.FINAL) {
      throw new ConflictError('Cannot update finalized quotation');
    }

    // Update fields
    if (updateData.customer !== undefined) {
      quotation.customer = updateData.customer as any;
    }
    if (updateData.currency !== undefined) {
      quotation.currency = updateData.currency;
    }
    if (updateData.notes !== undefined) {
      quotation.notes = updateData.notes;
    }

    const updatedQuotation = await quotation.save();

    appLogger.logQuotationActivity('updated', id);

    return this.formatQuotationResponse(updatedQuotation);
  }

  async listQuotations(query: ListQuotationsQuery): Promise<ListQuotationsResponse> {
    const {
      status,
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      search,
      startDate,
      endDate
    } = query;

    // Build filter
    const filter: any = {};

    if (status) {
      filter.status = status;
    }

    // Search in customer name, email, notes
    if (search && search.trim()) {
      const searchRegex = { $regex: search.trim(), $options: 'i' };
      filter.$or = [
        { 'customer.name': searchRegex },
        { 'customer.email': searchRegex },
        { notes: searchRegex },
        { 'lineItems.name': searchRegex },
      ];
    }

    // Date range filter
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) {
        filter.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        filter.createdAt.$lte = new Date(endDate);
      }
    }

    // Calculate pagination
    const skip = PaginationHelper.calculateSkip(page, limit);
    
    // Build sort object
    const sortObj: any = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    try {
      // Execute queries in parallel
      const [quotations, total] = await Promise.all([
        Quotation.find(filter)
          .sort(sortObj)
          .skip(skip)
          .limit(limit)
          .populate('lineItems.productId', 'sku name basePrice gstPercent unit')
          .lean(),
        Quotation.countDocuments(filter)
      ]);

      const pagination = PaginationHelper.createPaginationResponse(page, limit, total);

      return {
        quotations: quotations.map(q => this.formatQuotationResponse(q)),
        pagination,
      };
    } catch (error) {
      appLogger.error('Failed to fetch quotations', { error, query });
      throw new Error(`Failed to fetch quotations: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async finalizeQuotation(id: string): Promise<QuotationResponse> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid quotation ID format');
    }

    const quotation = await Quotation.findById(id);
    
    if (!quotation) {
      throw new NotFoundError('Quotation');
    }

    // Use the model's finalize method
    try {
      quotation.finalize();
      await quotation.save();

      appLogger.logQuotationActivity('finalized', id, quotation.lineItems.length);

      return this.formatQuotationResponse(quotation);
    } catch (error) {
      if (error instanceof Error) {
        throw new BadRequestError(error.message);
      }
      throw error;
    }
  }

  async addLineItem(quotationId: string, itemData: LineItemRequest): Promise<QuotationResponse> {
    if (!Types.ObjectId.isValid(quotationId)) {
      throw new BadRequestError('Invalid quotation ID format');
    }

    const quotation = await Quotation.findById(quotationId);
    
    if (!quotation) {
      throw new NotFoundError('Quotation');
    }

    if (quotation.status === QuotationStatus.FINAL) {
      throw new ConflictError('Cannot modify finalized quotation');
    }

    // Process the line item (validate product references, etc.)
    const processedItems = await this.processLineItems([itemData]);
    const processedItem = processedItems[0];

    // Use the model's addLineItem method
    if (processedItem) {
      quotation.addLineItem(processedItem);
    }
    await quotation.save();

    appLogger.logQuotationActivity('item_added', quotationId, quotation.lineItems.length);

    return this.formatQuotationResponse(quotation);
  }

  async updateLineItem(quotationId: string, itemIndex: number, updates: Partial<LineItemRequest>): Promise<QuotationResponse> {
    if (!Types.ObjectId.isValid(quotationId)) {
      throw new BadRequestError('Invalid quotation ID format');
    }

    const quotation = await Quotation.findById(quotationId);
    
    if (!quotation) {
      throw new NotFoundError('Quotation');
    }

    if (quotation.status === QuotationStatus.FINAL) {
      throw new ConflictError('Cannot modify finalized quotation');
    }

    if (itemIndex < 0 || itemIndex >= quotation.lineItems.length) {
      throw new BadRequestError('Invalid line item index');
    }

    // Validate product reference if updating productId
    if (updates.productId) {
      const product = await Product.findById(updates.productId);
      if (!product || !product.isActive) {
        throw new BadRequestError('Invalid or inactive product reference');
      }
    }

    // Use the model's updateLineItem method
    try {
      // Convert string productId to ObjectId if needed
      const processedUpdates: any = { ...updates };
      if (updates.productId && typeof updates.productId === 'string') {
        processedUpdates.productId = new (require('mongoose').Types.ObjectId)(updates.productId);
      }
      quotation.updateLineItem(itemIndex, processedUpdates);
      await quotation.save();

      appLogger.logQuotationActivity('item_updated', quotationId, quotation.lineItems.length);

      return this.formatQuotationResponse(quotation);
    } catch (error) {
      if (error instanceof Error) {
        throw new BadRequestError(error.message);
      }
      throw error;
    }
  }

  async removeLineItem(quotationId: string, itemIndex: number): Promise<QuotationResponse> {
    if (!Types.ObjectId.isValid(quotationId)) {
      throw new BadRequestError('Invalid quotation ID format');
    }

    const quotation = await Quotation.findById(quotationId);
    
    if (!quotation) {
      throw new NotFoundError('Quotation');
    }

    if (quotation.status === QuotationStatus.FINAL) {
      throw new ConflictError('Cannot modify finalized quotation');
    }

    if (itemIndex < 0 || itemIndex >= quotation.lineItems.length) {
      throw new BadRequestError('Invalid line item index');
    }

    // Use the model's removeLineItem method
    try {
      quotation.removeLineItem(itemIndex);
      await quotation.save();

      appLogger.logQuotationActivity('item_removed', quotationId, quotation.lineItems.length);

      return this.formatQuotationResponse(quotation);
    } catch (error) {
      if (error instanceof Error) {
        throw new BadRequestError(error.message);
      }
      throw error;
    }
  }

  async deleteQuotation(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid quotation ID format');
    }

    const result = await Quotation.findByIdAndDelete(id);

    if (!result) {
      throw new NotFoundError('Quotation');
    }

    appLogger.logQuotationActivity('deleted', id);
  }

  async getQuotationStats(): Promise<{
    total: number;
    drafts: number;
    finalized: number;
    totalValue: number;
    averageValue: number;
    recentActivity: {
      created: number;
      finalized: number;
    };
  }> {
    const now = new Date();
    const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [stats] = await Quotation.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          drafts: {
            $sum: { $cond: [{ $eq: ['$status', 'DRAFT'] }, 1, 0] }
          },
          finalized: {
            $sum: { $cond: [{ $eq: ['$status', 'FINAL'] }, 1, 0] }
          },
          totalValue: { $sum: '$totals.grandTotal' },
          recentCreated: {
            $sum: { $cond: [{ $gte: ['$createdAt', last30Days] }, 1, 0] }
          },
          recentFinalized: {
            $sum: { 
              $cond: [
                { 
                  $and: [
                    { $eq: ['$status', 'FINAL'] },
                    { $gte: ['$updatedAt', last30Days] }
                  ]
                }, 
                1, 
                0
              ] 
            }
          },
        }
      }
    ]);

    return {
      total: stats?.total || 0,
      drafts: stats?.drafts || 0,
      finalized: stats?.finalized || 0,
      totalValue: stats?.totalValue || 0,
      averageValue: stats?.total > 0 ? (stats?.totalValue || 0) / stats.total : 0,
      recentActivity: {
        created: stats?.recentCreated || 0,
        finalized: stats?.recentFinalized || 0,
      },
    };
  }

  async duplicateQuotation(id: string): Promise<QuotationResponse> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Invalid quotation ID format');
    }

    const originalQuotation = await Quotation.findById(id).lean();
    
    if (!originalQuotation) {
      throw new NotFoundError('Quotation');
    }

    // Create a new quotation based on the original
    const duplicateData: CreateQuotationRequest = {
      customer: originalQuotation.customer,
      lineItems: originalQuotation.lineItems.map(item => ({
        productId: item.productId?.toString(),
        sku: item.sku,
        name: item.name,
        qty: item.qty,
        unit: item.unit,
        unitPrice: item.unitPrice,
        gstPercent: item.gstPercent,
        discounts: item.discounts,
        source: item.source,
      })),
      currency: originalQuotation.currency,
      notes: `Copy of: ${originalQuotation.notes || 'Quotation'}`,
    };

    const duplicateQuotation = await this.createQuotation(duplicateData);

    appLogger.logQuotationActivity('duplicated', duplicateQuotation._id, duplicateQuotation.lineItems.length);

    return duplicateQuotation;
  }

  // Helper method to process line items and validate product references
  private async processLineItems(lineItems: LineItemRequest[]): Promise<ILineItem[]> {
    const processedItems: ILineItem[] = [];

    for (const item of lineItems) {
      const processedItem: any = {
        name: item.name,
        qty: item.qty || 0,
        unit: item.unit || 'unit',
        unitPrice: item.unitPrice || 0,
        gstPercent: item.gstPercent || 0,
        discounts: item.discounts || [],
        source: item.source || 'MANUAL',
        confidence: item.confidence,
        subTotal: 0,
        taxAmount: 0,
        total: 0,
      };

      // Handle product reference
      if (item.productId) {
        const product = await Product.findById(item.productId);
        if (product && product.isActive) {
          processedItem.productId = product._id;
          processedItem.sku = product.sku;
          // Use product data as defaults if not provided
          if (!item.unitPrice) {
            processedItem.unitPrice = product.basePrice;
          }
          if (!item.gstPercent) {
            processedItem.gstPercent = product.gstPercent;
          }
          if (!item.unit || item.unit === 'unit') {
            processedItem.unit = product.unit;
          }
        }
      } else if (item.sku) {
        // Try to find product by SKU
        const product = await Product.findOne({ 
          sku: item.sku.toUpperCase(),
          isActive: true 
        });
        if (product) {
          processedItem.productId = product._id;
          processedItem.sku = product.sku;
        } else {
          processedItem.sku = item.sku;
        }
      }

      processedItems.push(processedItem);
    }

    return processedItems;
  }

  private formatQuotationResponse(quotation: any): QuotationResponse {
    return {
      _id: quotation._id.toString(),
      status: quotation.status,
      customer: quotation.customer,
      lineItems: quotation.lineItems.map((item: any) => ({
        productId: item.productId?.toString(),
        sku: item.sku,
        name: item.name,
        qty: item.qty,
        unit: item.unit,
        unitPrice: item.unitPrice,
        gstPercent: item.gstPercent,
        discounts: item.discounts,
        subTotal: item.subTotal,
        taxAmount: item.taxAmount,
        total: item.total,
        source: item.source,
        confidence: item.confidence,
      })),
      currency: quotation.currency,
      notes: quotation.notes,
      totals: quotation.totals,
      ocrMeta: quotation.ocrMeta,
      createdBy: quotation.createdBy,
      createdAt: quotation.createdAt,
      updatedAt: quotation.updatedAt,
    };
  }
}
