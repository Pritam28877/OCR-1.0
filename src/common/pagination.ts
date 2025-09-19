import { z } from 'zod';

// Pagination query schema
export const paginationQuerySchema = z.object({
  page: z.string()
    .optional()
    .default('1')
    .transform(val => parseInt(val, 10))
    .pipe(z.number().int().min(1, 'Page must be at least 1')),
  limit: z.string()
    .optional()
    .default('10')
    .transform(val => parseInt(val, 10))
    .pipe(z.number().int().min(1, 'Limit must be at least 1').max(100, 'Limit cannot exceed 100')),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

// Pagination response interface
export interface PaginationResponse {
  page: number;
  limit: number;
  total: number;
  pages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

// Pagination utility class
export class PaginationHelper {
  static calculateSkip(page: number, limit: number): number {
    return (page - 1) * limit;
  }

  static calculateTotalPages(total: number, limit: number): number {
    return Math.ceil(total / limit);
  }

  static createPaginationResponse(
    page: number,
    limit: number,
    total: number
  ): PaginationResponse {
    const pages = this.calculateTotalPages(total, limit);
    
    return {
      page,
      limit,
      total,
      pages,
      hasNext: page < pages,
      hasPrev: page > 1,
    };
  }

  static validatePagination(page: number, limit: number): void {
    if (page < 1) {
      throw new Error('Page must be at least 1');
    }
    if (limit < 1) {
      throw new Error('Limit must be at least 1');
    }
    if (limit > 100) {
      throw new Error('Limit cannot exceed 100');
    }
  }
}

// Generic paginated response interface
export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationResponse;
}

// Helper function to create paginated response
export function createPaginatedResponse<T>(
  data: T[],
  page: number,
  limit: number,
  total: number
): PaginatedResponse<T> {
  return {
    data,
    pagination: PaginationHelper.createPaginationResponse(page, limit, total),
  };
}

// MongoDB aggregation pipeline for pagination
export function createPaginationPipeline(page: number, limit: number) {
  const skip = PaginationHelper.calculateSkip(page, limit);
  
  return [
    {
      $facet: {
        data: [
          { $skip: skip },
          { $limit: limit }
        ],
        count: [
          { $count: 'total' }
        ]
      }
    },
    {
      $project: {
        data: 1,
        total: { $arrayElemAt: ['$count.total', 0] },
        page: { $literal: page },
        limit: { $literal: limit },
        pages: {
          $ceil: {
            $divide: [
              { $ifNull: [{ $arrayElemAt: ['$count.total', 0] }, 0] },
              limit
            ]
          }
        }
      }
    }
  ];
}

// Sort helper for common sorting patterns
export interface SortOptions {
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export function createSortObject(options: SortOptions): Record<string, 1 | -1> {
  const { sortBy = 'createdAt', sortOrder = 'desc' } = options;
  return { [sortBy]: sortOrder === 'asc' ? 1 : -1 };
}

// Search and filter helpers
export interface SearchOptions {
  search?: string;
  searchFields?: string[];
}

export function createSearchFilter(options: SearchOptions): any {
  const { search, searchFields = ['name'] } = options;
  
  if (!search || search.trim().length === 0) {
    return {};
  }

  const searchTerm = search.trim();
  
  // Create search conditions for each field
  const searchConditions = searchFields.map(field => ({
    [field]: { $regex: searchTerm, $options: 'i' }
  }));

  return { $or: searchConditions };
}

// Date range filter helper
export interface DateRangeOptions {
  startDate?: string | Date;
  endDate?: string | Date;
  dateField?: string;
}

export function createDateRangeFilter(options: DateRangeOptions): any {
  const { startDate, endDate, dateField = 'createdAt' } = options;
  
  const filter: any = {};
  
  if (startDate || endDate) {
    filter[dateField] = {};
    
    if (startDate) {
      filter[dateField].$gte = new Date(startDate);
    }
    
    if (endDate) {
      const endDateObj = new Date(endDate);
      // Set to end of day if no time is specified
      if (typeof endDate === 'string' && !endDate.includes('T')) {
        endDateObj.setHours(23, 59, 59, 999);
      }
      filter[dateField].$lte = endDateObj;
    }
  }
  
  return filter;
}

// Combine multiple filters
export function combineFilters(...filters: any[]): any {
  const validFilters = filters.filter(filter => 
    filter && typeof filter === 'object' && Object.keys(filter).length > 0
  );
  
  if (validFilters.length === 0) {
    return {};
  }
  
  if (validFilters.length === 1) {
    return validFilters[0];
  }
  
  return { $and: validFilters };
}
