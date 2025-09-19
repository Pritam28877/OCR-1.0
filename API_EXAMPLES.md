# OCR Quotation Backend - API Usage Examples

This document provides practical examples for using the OCR Quotation Backend API.

## Setup

First, make sure you have the authentication token:

```bash
# Login to get JWT token
curl -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@yourcompany.com",
    "password": "your-admin-password"
  }'
```

Save the returned token for subsequent requests:
```bash
export JWT_TOKEN="your-jwt-token-here"
```

## Product Management Examples

### 1. Create Products

```bash
# Create a laptop product
curl -X POST http://localhost:8080/products \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "sku": "LAP001",
    "name": "Dell Inspiron 15",
    "description": "15-inch laptop with Intel i5 processor",
    "unit": "pcs",
    "basePrice": 45000,
    "gstPercent": 18
  }'

# Create a monitor
curl -X POST http://localhost:8080/products \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "sku": "MON001",
    "name": "Samsung 24-inch Monitor",
    "description": "Full HD LED monitor",
    "unit": "pcs",
    "basePrice": 12000,
    "gstPercent": 18
  }'
```

### 2. Bulk Import Products from Excel

```bash
# Import products from Excel file
curl -X POST http://localhost:8080/products/import/excel \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -F "file=@./sample_products.xlsx"
```

Sample Excel content:
| sku     | name              | description           | unit | basePrice | gstPercent | isActive |
|---------|-------------------|-----------------------|------|-----------|------------|----------|
| KEY001  | Wireless Keyboard | Logitech MX Keys      | pcs  | 8500      | 18         | TRUE     |
| MOU001  | Wireless Mouse    | Logitech MX Master 3  | pcs  | 7500      | 18         | TRUE     |
| CAB001  | USB-C Cable       | 2m charging cable     | pcs  | 800       | 18         | TRUE     |

### 3. Search and List Products

```bash
# Search products by name
curl -X GET "http://localhost:8080/products?search=laptop" \
  -H "Authorization: Bearer $JWT_TOKEN"

# List all products with pagination
curl -X GET "http://localhost:8080/products?page=1&limit=10" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Export products to Excel
curl -X GET http://localhost:8080/products/export/excel \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -o "products_export.xlsx"
```

## OCR Processing Examples

### 1. Process Invoice Image

```bash
# Upload and process an invoice image
curl -X POST http://localhost:8080/ocr/ingest \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -F "file=@./sample_invoice.jpg" \
  -F 'customer={"name": "ABC Suppliers", "email": "contact@abcsuppliers.com", "phone": "+91 9876543210"}' \
  -F 'notes=Quotation request from supplier - urgent'
```

### 2. Process PDF Quote

```bash
# Upload and process a PDF quotation
curl -X POST http://localhost:8080/ocr/ingest \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -F "file=@./vendor_quote.pdf"
```

Expected response:
```json
{
  "quotation": {
    "_id": "64a1234567890123456789ab",
    "status": "DRAFT",
    "customer": {
      "name": "ABC Suppliers",
      "email": "contact@abcsuppliers.com",
      "phone": "+91 9876543210"
    },
    "lineItems": [
      {
        "name": "Dell Inspiron 15",
        "sku": "LAP001",
        "qty": 2,
        "unit": "pcs",
        "unitPrice": 45000,
        "gstPercent": 18,
        "subTotal": 90000,
        "taxAmount": 16200,
        "total": 106200,
        "source": "MATCHED",
        "confidence": 0.95
      },
      {
        "name": "Samsung Monitor",
        "qty": 1,
        "unit": "pcs",
        "unitPrice": 12000,
        "gstPercent": 18,
        "subTotal": 12000,
        "taxAmount": 2160,
        "total": 14160,
        "source": "OCR",
        "confidence": 0.78
      }
    ],
    "totals": {
      "itemsSubTotal": 102000,
      "totalTax": 18360,
      "grandTotal": 120360
    },
    "currency": "INR",
    "notes": "Quotation request from supplier - urgent",
    "createdAt": "2024-01-15T10:30:00.000Z"
  },
  "summary": {
    "totalItemsFound": 2,
    "itemsMatched": 1,
    "averageConfidence": 0.865,
    "processingTimeMs": 3200
  }
}
```

## Quotation Management Examples

### 1. List Quotations

```bash
# List draft quotations
curl -X GET "http://localhost:8080/quotations?status=DRAFT" \
  -H "Authorization: Bearer $JWT_TOKEN"

# List all quotations with pagination
curl -X GET "http://localhost:8080/quotations?page=1&limit=5" \
  -H "Authorization: Bearer $JWT_TOKEN"
```

### 2. Edit Quotation

```bash
# Update customer information
curl -X PATCH http://localhost:8080/quotations/64a1234567890123456789ab \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "customer": {
      "name": "ABC Suppliers Pvt Ltd",
      "email": "billing@abcsuppliers.com",
      "phone": "+91 9876543210",
      "address": "123 Business Park, Mumbai, Maharashtra 400001"
    },
    "notes": "Updated quotation with correct billing details"
  }'
```

### 3. Manage Line Items

```bash
# Add a new line item
curl -X POST http://localhost:8080/quotations/64a1234567890123456789ab/items \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Wireless Mouse",
    "sku": "MOU001",
    "qty": 2,
    "unit": "pcs",
    "unitPrice": 7500,
    "gstPercent": 18
  }'

# Update existing line item (index 0)
curl -X PATCH http://localhost:8080/quotations/64a1234567890123456789ab/items/0 \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "qty": 3,
    "unitPrice": 44000,
    "discounts": [
      {
        "type": "PERCENT",
        "value": 5
      }
    ]
  }'

# Remove line item (index 1)
curl -X DELETE http://localhost:8080/quotations/64a1234567890123456789ab/items/1 \
  -H "Authorization: Bearer $JWT_TOKEN"
```

### 4. Finalize Quotation

```bash
# Finalize the quotation (convert from DRAFT to FINAL)
curl -X POST http://localhost:8080/quotations/64a1234567890123456789ab/finalize \
  -H "Authorization: Bearer $JWT_TOKEN"
```

## Advanced Examples

### 1. Create Manual Quotation

```bash
# Create a quotation manually (without OCR)
curl -X POST http://localhost:8080/quotations \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "customer": {
      "name": "XYZ Corporation",
      "email": "purchase@xyzcorp.com",
      "phone": "+91 9988776655"
    },
    "lineItems": [
      {
        "name": "Dell Laptop",
        "sku": "LAP001",
        "qty": 5,
        "unit": "pcs",
        "unitPrice": 45000,
        "gstPercent": 18,
        "source": "MANUAL"
      },
      {
        "name": "Wireless Keyboard",
        "sku": "KEY001",
        "qty": 5,
        "unit": "pcs",
        "unitPrice": 8500,
        "gstPercent": 18,
        "source": "MANUAL"
      }
    ],
    "notes": "Bulk order quotation for corporate client",
    "currency": "INR"
  }'
```

### 2. Apply Discounts

```bash
# Update line item with percentage discount
curl -X PATCH http://localhost:8080/quotations/64a1234567890123456789ab/items/0 \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "discounts": [
      {
        "type": "PERCENT",
        "value": 10
      },
      {
        "type": "FLAT",
        "value": 2000
      }
    ]
  }'
```

### 3. Check OCR Provider Status

```bash
# Get OCR provider status and configuration
curl -X GET http://localhost:8080/ocr/status \
  -H "Authorization: Bearer $JWT_TOKEN"
```

## Error Handling Examples

### Validation Errors
```bash
# This will return a validation error
curl -X POST http://localhost:8080/products \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "",
    "basePrice": -100
  }'
```

Response:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [
      {
        "field": "name",
        "message": "Product name is required"
      },
      {
        "field": "basePrice",
        "message": "Base price cannot be negative"
      }
    ]
  }
}
```

### File Upload Errors
```bash
# Upload unsupported file type
curl -X POST http://localhost:8080/ocr/ingest \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -F "file=@./document.txt"
```

Response:
```json
{
  "error": {
    "code": "INVALID_FILE_TYPE",
    "message": "File type not supported. Allowed types: image/jpeg, image/png, image/gif, image/webp, image/bmp, image/tiff, application/pdf"
  }
}
```

## Testing with Sample Data

Here's a complete workflow to test the system:

```bash
# 1. Login and get token
TOKEN=$(curl -s -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "password123"}' \
  | jq -r '.token')

# 2. Create sample products
curl -X POST http://localhost:8080/products \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sku": "TEST001", "name": "Test Laptop", "basePrice": 50000, "gstPercent": 18}'

# 3. Upload test image (you'll need to have a test image)
QUOTATION_ID=$(curl -s -X POST http://localhost:8080/ocr/ingest \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@./test_invoice.jpg" \
  | jq -r '.quotation._id')

# 4. Update the quotation
curl -X PATCH http://localhost:8080/quotations/$QUOTATION_ID \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"notes": "Test quotation updated via API"}'

# 5. Finalize the quotation
curl -X POST http://localhost:8080/quotations/$QUOTATION_ID/finalize \
  -H "Authorization: Bearer $TOKEN"

echo "Test workflow completed. Quotation ID: $QUOTATION_ID"
```

This completes the practical API usage examples. Use these as a reference for integrating with the OCR Quotation Backend system.
