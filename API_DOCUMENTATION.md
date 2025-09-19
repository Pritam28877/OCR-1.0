# OCR Quotation Backend - API Documentation

## Overview

The OCR Quotation Backend is a production-ready REST API for managing OCR-based quotation processing. It provides endpoints for authentication, product management, file processing with OCR, and quotation lifecycle management.

**Base URL:** `http://localhost:8080`  
**API Version:** v1  
**Content-Type:** `application/json` (unless specified otherwise)

## Table of Contents

- [Authentication](#authentication)
- [Error Handling](#error-handling)
- [Rate Limiting](#rate-limiting)
- [API Endpoints](#api-endpoints)
  - [Authentication](#authentication-endpoints)
  - [Products](#products-endpoints)
  - [OCR Processing](#ocr-endpoints)
  - [Quotations](#quotations-endpoints)
- [Data Models](#data-models)
- [File Upload Specifications](#file-upload-specifications)

## Authentication

The API uses JWT (JSON Web Token) authentication. All protected endpoints require a valid JWT token in the Authorization header.

### Authentication Flow
1. Login with admin credentials to obtain a JWT token
2. Include the token in the Authorization header for subsequent requests
3. Tokens expire after 24 hours

### Authorization Header
```
Authorization: Bearer <jwt-token>
```

## Error Handling

All errors follow a consistent JSON format:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error message",
    "details": [
      {
        "field": "fieldName",
        "message": "Field-specific error message"
      }
    ]
  }
}
```

### Common Error Codes
- `VALIDATION_ERROR` (400) - Request validation failed
- `UNAUTHORIZED` (401) - Authentication required or invalid token
- `FORBIDDEN` (403) - Insufficient permissions
- `NOT_FOUND` (404) - Resource not found
- `CONFLICT` (409) - Resource already exists or conflict
- `PAYLOAD_TOO_LARGE` (413) - File size exceeds limit
- `UNSUPPORTED_MEDIA_TYPE` (415) - Invalid file type
- `RATE_LIMIT_EXCEEDED` (429) - Too many requests
- `INTERNAL_ERROR` (500) - Server error

## Rate Limiting

- **Limit:** 100 requests per minute per IP address
- **Headers:** Rate limit status is returned in response headers:
  - `X-RateLimit-Limit`: Request limit
  - `X-RateLimit-Remaining`: Remaining requests
  - `X-RateLimit-Reset`: Reset time (Unix timestamp)

---

# API Endpoints

## Authentication Endpoints

### POST /auth/login
Authenticate admin user and obtain JWT token.

**Request Body:**
```json
{
  "email": "admin@example.com",
  "password": "password123"
}
```

**Validation:**
- `email`: Valid email address, required
- `password`: Non-empty string, max 100 characters

**Response (200):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "_id": "64a1234567890123456789ab",
    "email": "admin@example.com",
    "role": "ADMIN",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:00.000Z"
  }
}
```

### POST /auth/logout
Logout user (optional - JWT tokens are stateless).

**Authentication:** Required

**Response (200):**
```json
{
  "message": "Logged out successfully"
}
```

### GET /auth/me
Get current authenticated user profile.

**Authentication:** Required

**Response (200):**
```json
{
  "_id": "64a1234567890123456789ab",
  "email": "admin@example.com",
  "role": "ADMIN",
  "createdAt": "2024-01-15T10:30:00.000Z",
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

---

## Products Endpoints

### GET /products
List products with search, filtering, and pagination.

**Authentication:** Required

**Query Parameters:**
- `search` (string, optional): Search in product name
- `page` (integer, optional, default: 1): Page number
- `limit` (integer, optional, default: 10, max: 100): Items per page
- `active` (boolean, optional): Filter by active status
- `sortBy` (enum, optional, default: 'name'): Sort field ['name', 'basePrice', 'gstPercent', 'createdAt', 'updatedAt']
- `sortOrder` (enum, optional, default: 'asc'): Sort direction ['asc', 'desc']

**Response (200):**
```json
{
  "products": [
    {
      "_id": "64a1234567890123456789ab",
      "sku": "LAP001",
      "name": "Dell Inspiron 15",
      "description": "15-inch laptop with Intel i5 processor",
      "unit": "pcs",
      "basePrice": 45000,
      "gstPercent": 18,
      "isActive": true,
      "priceWithGst": 53100,
      "createdAt": "2024-01-15T10:30:00.000Z",
      "updatedAt": "2024-01-15T10:30:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 25,
    "pages": 3,
    "hasNext": true,
    "hasPrev": false
  }
}
```

### GET /products/:id
Get single product by ID.

**Authentication:** Required

**Response (200):** Single product object (same structure as list item)

### POST /products
Create a new product.

**Authentication:** Required

**Request Body:**
```json
{
  "sku": "LAP001",
  "name": "Dell Inspiron 15",
  "description": "15-inch laptop with Intel i5 processor",
  "unit": "pcs",
  "basePrice": 45000,
  "gstPercent": 18,
  "isActive": true
}
```

**Validation:**
- `sku` (string, optional): 2-20 chars, alphanumeric with hyphens/underscores, uppercase
- `name` (string, required): 2-200 characters
- `description` (string, optional): Max 1000 characters
- `unit` (string, optional, default: 'unit'): Max 20 characters
- `basePrice` (number, required): Non-negative, rounded to 2 decimals
- `gstPercent` (number, optional, default: 0): 0-100
- `isActive` (boolean, optional, default: true)

**Response (201):** Created product object

### PATCH /products/:id
Update existing product.

**Authentication:** Required

**Request Body:** Same as create, all fields optional

**Response (200):** Updated product object

### DELETE /products/:id
Delete product (soft delete - sets isActive to false).

**Authentication:** Required

**Response (200):**
```json
{
  "message": "Product deleted successfully"
}
```

### POST /products/import/excel
Bulk import products from Excel file.

**Authentication:** Required

**Content-Type:** `multipart/form-data`

**Form Data:**
- `file`: Excel file (.xlsx, .xls)

**Expected Excel Columns:**
- `sku` (optional): Product SKU
- `name` (required): Product name
- `description` (optional): Product description
- `unit` (optional): Unit of measurement
- `basePrice` (required): Base price
- `gstPercent` (optional): GST percentage
- `isActive` (optional): Active status (TRUE/FALSE)

**Response (200):**
```json
{
  "message": "Products imported successfully",
  "summary": {
    "total": 100,
    "created": 85,
    "updated": 10,
    "skipped": 5
  },
  "details": [
    {
      "row": 3,
      "action": "created",
      "product": {
        "sku": "LAP001",
        "name": "Dell Laptop"
      }
    }
  ],
  "errors": [
    {
      "row": 15,
      "reason": "Duplicate SKU",
      "product": {
        "name": "Invalid Product"
      }
    }
  ]
}
```

### GET /products/export/excel
Export all active products to Excel file.

**Authentication:** Required

**Query Parameters:**
- `active` (boolean, optional, default: true): Include only active products

**Response (200):** Excel file download
- **Content-Type:** `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
- **Content-Disposition:** `attachment; filename="products_export_YYYY-MM-DD.xlsx"`

---

## OCR Endpoints

### POST /ocr/ingest
Process image or PDF file for OCR and create draft quotation.

**Authentication:** Required

**Content-Type:** `multipart/form-data`

**Form Data:**
- `file`: Image (.jpg, .jpeg, .png, .gif, .webp, .bmp, .tiff) or PDF file
- `customer` (optional): JSON string with customer information
- `notes` (optional): Additional notes for the quotation

**File Limits:**
- Max size: 10MB
- Supported formats: JPEG, PNG, GIF, WebP, BMP, TIFF, PDF

**Customer JSON Format:**
```json
{
  "name": "ABC Suppliers",
  "email": "contact@abcsuppliers.com",
  "phone": "+91 9876543210",
  "address": "123 Business Park, Mumbai"
}
```

**Response (200):**
```json
{
  "quotation": {
    "_id": "64a1234567890123456789ab",
    "status": "DRAFT",
    "customer": {
      "name": "ABC Suppliers",
      "email": "contact@abcsuppliers.com",
      "phone": "+91 9876543210",
      "address": "123 Business Park, Mumbai"
    },
    "lineItems": [
      {
        "name": "Dell Inspiron 15",
        "sku": "LAP001",
        "qty": 2,
        "unit": "pcs",
        "unitPrice": 45000,
        "gstPercent": 18,
        "discounts": [],
        "subTotal": 90000,
        "taxAmount": 16200,
        "total": 106200,
        "source": "MATCHED",
        "confidence": 0.95
      }
    ],
    "totals": {
      "itemsSubTotal": 90000,
      "totalTax": 16200,
      "grandTotal": 106200
    },
    "currency": "INR",
    "notes": "OCR processed quotation",
    "ocrMeta": {
      "filePath": "uploads/2024/01/15/file_123.jpg",
      "rawTextPreview": "Dell Inspiron 15 x2 @ ₹45,000 each...",
      "provider": "google_vision",
      "durationMs": 2500
    },
    "createdBy": "ADMIN",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:00.000Z"
  },
  "summary": {
    "totalItemsFound": 2,
    "itemsMatched": 1,
    "averageConfidence": 0.85,
    "processingTimeMs": 3200
  }
}
```

### GET /ocr/status
Get OCR provider status and configuration.

**Authentication:** Required

**Response (200):**
```json
{
  "name": "google_vision",
  "available": true,
  "configuration": {
    "provider": "google_vision",
    "languages": ["en"],
    "timeout": 30000,
    "supportedFormats": [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "image/bmp",
      "image/tiff",
      "application/pdf"
    ]
  },
  "stats": {
    "totalProcessed": 156,
    "successRate": 0.94,
    "averageProcessingTime": 2800
  }
}
```

### POST /ocr/reprocess/:quotationId
Reprocess an existing quotation's OCR data.

**Authentication:** Required

**Response (200):** Same as `/ocr/ingest`

---

## Quotations Endpoints

### GET /quotations
List quotations with filtering and pagination.

**Authentication:** Required

**Query Parameters:**
- `status` (enum, optional): Filter by status ['DRAFT', 'FINAL']
- `page` (integer, optional, default: 1): Page number
- `limit` (integer, optional, default: 10, max: 100): Items per page
- `sortBy` (enum, optional, default: 'createdAt'): Sort field ['createdAt', 'updatedAt', 'grandTotal']
- `sortOrder` (enum, optional, default: 'desc'): Sort direction ['asc', 'desc']
- `search` (string, optional): Search in customer name/email
- `startDate` (ISO datetime, optional): Filter from date
- `endDate` (ISO datetime, optional): Filter to date

**Response (200):**
```json
{
  "quotations": [
    {
      "_id": "64a1234567890123456789ab",
      "status": "DRAFT",
      "customer": {...},
      "lineItems": [...],
      "totals": {...},
      "currency": "INR",
      "notes": "Sample quotation",
      "createdBy": "ADMIN",
      "createdAt": "2024-01-15T10:30:00.000Z",
      "updatedAt": "2024-01-15T10:30:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 45,
    "pages": 5,
    "hasNext": true,
    "hasPrev": false
  }
}
```

### GET /quotations/stats
Get quotation statistics and analytics.

**Authentication:** Required

**Response (200):**
```json
{
  "total": 156,
  "drafts": 89,
  "finalized": 67,
  "totalValue": 2450000,
  "averageValue": 15705.13,
  "recentActivity": {
    "created": 12,
    "finalized": 8
  }
}
```

### GET /quotations/:id
Get single quotation by ID.

**Authentication:** Required

**Response (200):** Single quotation object

### POST /quotations
Create new quotation manually (without OCR).

**Authentication:** Required

**Request Body:**
```json
{
  "customer": {
    "name": "XYZ Corporation",
    "email": "purchase@xyzcorp.com",
    "phone": "+91 9988776655",
    "address": "456 Corporate Plaza, Bangalore"
  },
  "lineItems": [
    {
      "name": "Dell Laptop",
      "sku": "LAP001",
      "qty": 5,
      "unit": "pcs",
      "unitPrice": 45000,
      "gstPercent": 18,
      "source": "MANUAL",
      "discounts": [
        {
          "type": "PERCENT",
          "value": 5
        }
      ]
    }
  ],
  "currency": "INR",
  "notes": "Manual quotation for bulk order"
}
```

**Response (201):** Created quotation object

### PATCH /quotations/:id
Update quotation details (customer, notes, currency).

**Authentication:** Required  
**Restriction:** Only DRAFT quotations can be updated

**Request Body:**
```json
{
  "customer": {
    "name": "Updated Customer Name",
    "email": "updated@email.com"
  },
  "notes": "Updated notes",
  "currency": "USD"
}
```

**Response (200):** Updated quotation object

### DELETE /quotations/:id
Delete quotation (soft delete).

**Authentication:** Required  
**Restriction:** Only DRAFT quotations can be deleted

**Response (200):**
```json
{
  "message": "Quotation deleted successfully"
}
```

### POST /quotations/:id/finalize
Convert draft quotation to final status.

**Authentication:** Required  
**Restriction:** Only DRAFT quotations with at least one line item

**Response (200):** Finalized quotation object

### POST /quotations/:id/items
Add new line item to quotation.

**Authentication:** Required  
**Restriction:** Only DRAFT quotations

**Request Body:**
```json
{
  "name": "Wireless Mouse",
  "sku": "MOU001",
  "qty": 2,
  "unit": "pcs",
  "unitPrice": 7500,
  "gstPercent": 18,
  "discounts": [
    {
      "type": "FLAT",
      "value": 500
    }
  ]
}
```

**Response (200):** Updated quotation object

### PATCH /quotations/:id/items/:itemIndex
Update existing line item.

**Authentication:** Required  
**Restriction:** Only DRAFT quotations

**Request Body:** Partial line item (any fields can be updated)

**Response (200):** Updated quotation object

### DELETE /quotations/:id/items/:itemIndex
Remove line item from quotation.

**Authentication:** Required  
**Restriction:** Only DRAFT quotations

**Response (200):** Updated quotation object

---

# Data Models

## Product Model
```json
{
  "_id": "ObjectId",
  "sku": "string (optional, unique)",
  "name": "string (required)",
  "description": "string (optional)",
  "unit": "string (default: 'unit')",
  "basePrice": "number (required)",
  "gstPercent": "number (default: 0)",
  "isActive": "boolean (default: true)",
  "priceWithGst": "number (computed)",
  "createdAt": "DateTime",
  "updatedAt": "DateTime"
}
```

## Quotation Model
```json
{
  "_id": "ObjectId",
  "status": "enum ['DRAFT', 'FINAL']",
  "customer": {
    "name": "string (optional)",
    "email": "string (optional)",
    "phone": "string (optional)",
    "address": "string (optional)"
  },
  "lineItems": [
    {
      "productId": "ObjectId (optional)",
      "sku": "string (optional)",
      "name": "string (required)",
      "qty": "number (required)",
      "unit": "string (default: 'unit')",
      "unitPrice": "number (required)",
      "gstPercent": "number (default: 0)",
      "discounts": [
        {
          "type": "enum ['PERCENT', 'FLAT']",
          "value": "number"
        }
      ],
      "subTotal": "number (computed)",
      "taxAmount": "number (computed)",
      "total": "number (computed)",
      "source": "enum ['OCR', 'MANUAL', 'MATCHED']",
      "confidence": "number (0-1, optional)"
    }
  ],
  "totals": {
    "itemsSubTotal": "number (computed)",
    "totalTax": "number (computed)",
    "grandTotal": "number (computed)"
  },
  "currency": "string (default: 'INR')",
  "notes": "string (optional)",
  "ocrMeta": {
    "filePath": "string",
    "rawTextPreview": "string (optional)",
    "provider": "string",
    "durationMs": "number (optional)"
  },
  "createdBy": "enum ['ADMIN']",
  "createdAt": "DateTime",
  "updatedAt": "DateTime"
}
```

## User Model
```json
{
  "_id": "ObjectId",
  "email": "string (unique, required)",
  "role": "enum ['ADMIN']",
  "createdAt": "DateTime",
  "updatedAt": "DateTime"
}
```

---

# File Upload Specifications

## Supported File Types

### Images
- **JPEG** (.jpg, .jpeg) - `image/jpeg`
- **PNG** (.png) - `image/png`
- **GIF** (.gif) - `image/gif`
- **WebP** (.webp) - `image/webp`
- **BMP** (.bmp) - `image/bmp`
- **TIFF** (.tiff, .tif) - `image/tiff`

### Documents
- **PDF** (.pdf) - `application/pdf`

## File Limits
- **Maximum file size:** 10MB (10,485,760 bytes)
- **Upload path:** Files are stored in `uploads/YYYY/MM/DD/` directory structure
- **Naming:** Files are renamed with UUID to prevent conflicts

## Excel File Specifications

### Product Import Template
| Column | Type | Required | Description |
|--------|------|----------|-------------|
| sku | String | No | Product SKU (auto-generated if empty) |
| name | String | Yes | Product name (2-200 chars) |
| description | String | No | Product description (max 1000 chars) |
| unit | String | No | Unit of measurement (default: 'unit') |
| basePrice | Number | Yes | Base price (non-negative) |
| gstPercent | Number | No | GST percentage (0-100, default: 0) |
| isActive | Boolean | No | Active status (TRUE/FALSE, default: TRUE) |

### Export Format
Products are exported with all fields including computed fields like `priceWithGst`, timestamps, and internal IDs.

---

# Setup and Configuration

## Environment Variables

Required environment variables for OCR functionality:

```bash
# OCR Configuration
OCR_PROVIDER=google_vision
OCR_LANGS=en

# Google Cloud Configuration
GOOGLE_APPLICATION_CREDENTIALS=./path/to/service-account-key.json
GOOGLE_CLOUD_PROJECT_ID=your-google-cloud-project-id

# Database
MONGODB_URI=mongodb://localhost:27017/ocr-quotations

# JWT Configuration
JWT_SECRET=your-secure-jwt-secret
JWT_EXPIRES_IN=24h

# Upload Configuration
UPLOAD_DIR=uploads
MAX_FILE_SIZE=10485760

# Server Configuration
PORT=8080
NODE_ENV=production
```

## Rate Limiting Configuration

Default rate limiting settings:
- **Window:** 1 minute (60 seconds)
- **Max requests:** 100 per window
- **Skip successful requests:** false
- **Allow list:** localhost (127.0.0.1, ::1)

## CORS Configuration

Default CORS settings:
- **Allowed origins:** Configurable via environment
- **Allowed methods:** GET, POST, PATCH, DELETE, OPTIONS
- **Allowed headers:** Content-Type, Authorization
- **Credentials:** Enabled

---

This API documentation provides comprehensive coverage of all endpoints, data models, and configuration options for the OCR Quotation Backend system.
