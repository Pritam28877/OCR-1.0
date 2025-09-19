import * as XLSX from 'xlsx';
import { ExcelImportRow, ExcelImportResult, excelImportRowSchema } from './product.schemas';
import Product, { IProduct } from '../../db/models/Product';
import { z } from 'zod';
import * as fs from 'fs';

export class ExcelService {
  // Required columns for import
  private readonly requiredColumns = ['name', 'basePrice'];
  
  // Column mapping for flexible header names
  private readonly columnMappings: Record<string, string> = {
    // SKU variations
    'sku': 'sku',
    'code': 'sku',
    'product_code': 'sku',
    'item_code': 'sku',
    'part_no': 'sku',
    'part_number': 'sku',
    
    // Name variations
    'name': 'name',
    'product_name': 'name',
    'item_name': 'name',
    'title': 'name',
    
    // Description variations
    'description': 'description',
    'desc': 'description',
    'details': 'description',
    'product_description': 'description',
    
    // Unit variations
    'unit': 'unit',
    'units': 'unit',
    'uom': 'unit',
    'unit_of_measure': 'unit',
    
    // Price variations
    'basePrice': 'basePrice',
    'base_price': 'basePrice',
    'price': 'basePrice',
    'unit_price': 'basePrice',
    'cost': 'basePrice',
    'amount': 'basePrice',
    
    // GST variations
    'gstPercent': 'gstPercent',
    'gst_percent': 'gstPercent',
    'gst': 'gstPercent',
    'tax_percent': 'gstPercent',
    'tax': 'gstPercent',
    'vat': 'gstPercent',
    
    // Active status variations
    'isActive': 'isActive',
    'is_active': 'isActive',
    'active': 'isActive',
    'status': 'isActive',
    'enabled': 'isActive',
  };

  async importFromExcel(filePath: string): Promise<ExcelImportResult> {
    try {
      // Read Excel file
      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0];
      
      if (!sheetName) {
        throw new Error('Excel file contains no sheets');
      }

      const worksheet = workbook.Sheets[sheetName];
      if (!worksheet) {
        throw new Error('Invalid worksheet');
      }
      const rawData = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

      if (rawData.length === 0) {
        throw new Error('Excel file contains no data');
      }

      // Normalize headers and validate
      const normalizedData = this.normalizeHeaders(rawData);
      this.validateRequiredColumns(normalizedData);

      // Process each row
      const result: ExcelImportResult = {
        summary: {
          created: 0,
          updated: 0,
          skipped: 0,
          total: normalizedData.length,
        },
        errors: [],
        details: [],
      };

      for (let i = 0; i < normalizedData.length; i++) {
        const rowNumber = i + 2; // Excel row number (header is row 1)
        const rowData = normalizedData[i];

        try {
          // Validate and parse row data
          const validatedRow = excelImportRowSchema.parse(rowData);
          
          // Process the row
          const rowResult = await this.processRow(validatedRow, rowNumber);
          
          // Update summary and details
          result.summary[rowResult.action]++;
          result.details.push(rowResult);

        } catch (error) {
          result.summary.skipped++;
          
          let errorMessage = 'Unknown error';
          if (error instanceof z.ZodError) {
            errorMessage = error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('; ');
          } else if (error instanceof Error) {
            errorMessage = error.message;
          }

          result.errors.push({
            row: rowNumber,
            reason: errorMessage,
            data: rowData,
          });

          result.details.push({
            row: rowNumber,
            action: 'skipped',
            product: {
              name: rowData.name || 'Unknown',
            },
            reason: errorMessage,
          });
        }
      }

      return result;

    } catch (error) {
      throw new Error(`Failed to import Excel file: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async exportToExcel(): Promise<Buffer> {
    try {
      // Fetch all active products
      const products = await Product.find({ isActive: true })
        .sort({ name: 1 })
        .lean();

      // Convert products to export format
      const exportData = products.map(product => ({
        sku: product.sku || '',
        name: product.name,
        description: product.description || '',
        unit: product.unit,
        basePrice: product.basePrice,
        gstPercent: product.gstPercent,
        isActive: product.isActive ? 'TRUE' : 'FALSE',
        createdAt: product.createdAt.toISOString(),
        updatedAt: product.updatedAt.toISOString(),
      }));

      // Create workbook and worksheet
      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.json_to_sheet(exportData);

      // Set column widths
      const columnWidths = [
        { wch: 15 }, // sku
        { wch: 30 }, // name
        { wch: 40 }, // description
        { wch: 10 }, // unit
        { wch: 12 }, // basePrice
        { wch: 12 }, // gstPercent
        { wch: 10 }, // isActive
        { wch: 20 }, // createdAt
        { wch: 20 }, // updatedAt
      ];
      worksheet['!cols'] = columnWidths;

      // Add worksheet to workbook
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Products');

      // Generate buffer
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      
      return buffer;

    } catch (error) {
      throw new Error(`Failed to export to Excel: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  generateSampleExcel(): Buffer {
    const sampleData = [
      {
        sku: 'LAP001',
        name: 'Dell Inspiron 15',
        description: '15-inch laptop with Intel i5 processor',
        unit: 'pcs',
        basePrice: 45000,
        gstPercent: 18,
        isActive: 'TRUE',
      },
      {
        sku: 'MON001',
        name: 'Samsung 24-inch Monitor',
        description: 'Full HD LED monitor',
        unit: 'pcs',
        basePrice: 12000,
        gstPercent: 18,
        isActive: 'TRUE',
      },
      {
        sku: '',
        name: 'Wireless Mouse',
        description: 'Logitech MX Master 3',
        unit: 'pcs',
        basePrice: 7500,
        gstPercent: 18,
        isActive: 'TRUE',
      },
    ];

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(sampleData);

    // Set column widths
    const columnWidths = [
      { wch: 15 }, // sku
      { wch: 30 }, // name
      { wch: 40 }, // description
      { wch: 10 }, // unit
      { wch: 12 }, // basePrice
      { wch: 12 }, // gstPercent
      { wch: 10 }, // isActive
    ];
    worksheet['!cols'] = columnWidths;

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sample Products');

    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  private normalizeHeaders(data: any[]): any[] {
    return data.map(row => {
      const normalizedRow: any = {};
      
      for (const [key, value] of Object.entries(row)) {
        const normalizedKey = key.toLowerCase().trim().replace(/\s+/g, '_');
        const mappedKey = this.columnMappings[normalizedKey] || normalizedKey;
        normalizedRow[mappedKey] = value;
      }
      
      return normalizedRow;
    });
  }

  private validateRequiredColumns(data: any[]): void {
    if (data.length === 0) {
      throw new Error('No data found in Excel file');
    }

    const firstRow = data[0];
    const availableColumns = Object.keys(firstRow);
    
    const missingColumns = this.requiredColumns.filter(
      required => !availableColumns.includes(required)
    );

    if (missingColumns.length > 0) {
      throw new Error(`Missing required columns: ${missingColumns.join(', ')}. Available columns: ${availableColumns.join(', ')}`);
    }
  }

  private async processRow(rowData: ExcelImportRow, rowNumber: number): Promise<{
    row: number;
    action: 'created' | 'updated' | 'skipped';
    product: { sku?: string; name: string };
    reason?: string;
  }> {
    try {
      // Determine upsert strategy
      let existingProduct: IProduct | null = null;

      // First try to find by SKU if provided
      if (rowData.sku && rowData.sku.trim()) {
        existingProduct = await Product.findOne({ 
          sku: rowData.sku.trim().toUpperCase() 
        });
      }

      // If not found by SKU, try to find by exact name match
      if (!existingProduct) {
        existingProduct = await Product.findOne({ 
          name: { $regex: `^${this.escapeRegex(rowData.name)}$`, $options: 'i' }
        });
      }

      const productData = {
        sku: rowData.sku?.trim().toUpperCase() || undefined,
        name: rowData.name.trim(),
        description: rowData.description?.trim() || undefined,
        unit: rowData.unit?.trim() || 'unit',
        basePrice: Math.round(rowData.basePrice * 100) / 100,
        gstPercent: rowData.gstPercent || 0,
        isActive: rowData.isActive ?? true,
      };

      if (existingProduct) {
        // Update existing product
        Object.assign(existingProduct, productData);
        await existingProduct.save();

        return {
          row: rowNumber,
          action: 'updated',
          product: {
            ...(existingProduct.sku && { sku: existingProduct.sku }),
            name: existingProduct.name,
          },
        };
      } else {
        // Create new product
        const newProduct = new Product(productData);
        await newProduct.save();

        return {
          row: rowNumber,
          action: 'created',
          product: {
            ...(newProduct.sku && { sku: newProduct.sku }),
            name: newProduct.name,
          },
        };
      }

    } catch (error) {
      if (error instanceof Error) {
        // Handle duplicate key errors
        if (error.message.includes('E11000') || error.message.includes('duplicate key')) {
          return {
            row: rowNumber,
            action: 'skipped',
            product: {
              ...(rowData.sku && { sku: rowData.sku }),
              name: rowData.name,
            },
            reason: 'Duplicate SKU or name',
          };
        }
      }

      throw error;
    }
  }

  private escapeRegex(string: string): string {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Clean up uploaded files
  static cleanupFile(filePath: string): void {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error) {
      console.error('Error cleaning up file:', error);
    }
  }
}
