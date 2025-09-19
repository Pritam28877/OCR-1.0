# OCR Quotation Backend

A production-ready backend system that uses Google Cloud Vision API to extract text from images and PDFs, parse line items, match them to a product catalog, and create editable quotations. Built with Node.js, TypeScript, Fastify, and MongoDB.

## 🚀 Features

- **OCR Processing**: Google Cloud Vision API integration for high-accuracy text extraction from images and PDFs
- **Intelligent Parsing**: Rule-based parsing with confidence scoring for extracting line items
- **Smart Matching**: Fuzzy matching algorithms (Jaro-Winkler + Levenshtein) to match parsed items to product catalog
- **Product Management**: Full CRUD operations with Excel import/export functionality
- **Quotation Management**: Draft creation, editing, and finalization with automatic total calculations
- **Authentication**: JWT-based single-user admin authentication
- **File Upload**: Secure file handling with type validation and size limits
- **Error Handling**: Comprehensive error handling with detailed logging
- **Type Safety**: Full TypeScript implementation with strict typing

## 📋 Prerequisites

- **Node.js**: 20.x or higher
- **MongoDB**: 4.4 or higher (local or MongoDB Atlas)
- **Google Cloud Project**: With Vision API enabled
- **Google Cloud Service Account**: JSON key file for authentication

## 🛠️ Installation

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd ocr-quotation-backend
npm install
```

### 2. Google Cloud Setup

1. Create a Google Cloud Project:
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select an existing one

2. Enable Vision API:
   - Navigate to APIs & Services > Library
   - Search for "Vision API" and enable it

3. Create Service Account:
   - Go to APIs & Services > Credentials
   - Click "Create Credentials" > "Service Account"
   - Download the JSON key file
   - Store it securely in your project directory

### 3. Environment Configuration

Copy the example environment file:

```bash
cp env.example .env
```

Update the `.env` file with your configuration:

```bash
# Server Configuration
PORT=8080

# Database
MONGODB_URI=mongodb://localhost:27017/quote_ai

# Authentication
JWT_SECRET=your-super-secure-jwt-secret-at-least-32-characters
ADMIN_EMAIL=admin@yourcompany.com
ADMIN_PASSWORD=your-secure-admin-password

# File Storage
UPLOAD_DIR=./uploads

# OCR Configuration
OCR_PROVIDER=google_vision
OCR_LANGS=en

# Google Cloud Configuration
GOOGLE_APPLICATION_CREDENTIALS=./path/to/your-service-account-key.json
GOOGLE_CLOUD_PROJECT_ID=your-google-cloud-project-id

# CORS
CORS_ORIGIN=http://localhost:3000

# Logging
LOG_LEVEL=info

# Rate Limiting
RATE_LIMIT_MAX=100
RATE_LIMIT_WINDOW_MS=60000
```

### 4. Database Setup

Make sure MongoDB is running locally, or use MongoDB Atlas:

```bash
# For local MongoDB
mongod

# The application will automatically create the database and collections
```

## 🚦 Running the Application

### Development Mode

```bash
npm run dev
```

### Production Mode

```bash
npm run build
npm start
```

### Seed Admin User

```bash
npm run seed
```

This creates the admin user from your environment variables.

## 📚 API Documentation

### Authentication

#### Login
```http
POST /auth/login
Content-Type: application/json

{
  "email": "admin@yourcompany.com",
  "password": "your-admin-password"
}

Response:
{
  "token": "jwt-token-here",
  "user": {
    "_id": "user-id",
    "email": "admin@yourcompany.com",
    "role": "ADMIN"
  }
}
```

#### Get Profile
```http
GET /auth/me
Authorization: Bearer <jwt-token>

Response:
{
  "_id": "user-id",
  "email": "admin@yourcompany.com",
  "role": "ADMIN"
}
```

### Products

#### List Products
```http
GET /products?search=laptop&page=1&limit=10
Authorization: Bearer <jwt-token>

Response:
{
  "products": [...],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 25,
    "pages": 3
  }
}
```

#### Create Product
```http
POST /products
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "sku": "LAP001",
  "name": "Dell Laptop",
  "description": "High performance laptop",
  "unit": "pcs",
  "basePrice": 45000,
  "gstPercent": 18
}
```

#### Import Products from Excel
```http
POST /products/import/excel
Authorization: Bearer <jwt-token>
Content-Type: multipart/form-data

Form Data:
- file: <excel-file>

Response:
{
  "summary": {
    "created": 15,
    "updated": 5,
    "skipped": 2
  },
  "errors": [
    {
      "row": 3,
      "reason": "Invalid price format"
    }
  ]
}
```

#### Export Products to Excel
```http
GET /products/export/excel
Authorization: Bearer <jwt-token>

Response: Excel file download
```

### OCR & Quotations

#### Process Image/PDF for OCR
```http
POST /ocr/ingest
Authorization: Bearer <jwt-token>
Content-Type: multipart/form-data

Form Data:
- file: <image-or-pdf-file>
- customer: {"name": "John Doe", "email": "john@example.com"} (optional)
- notes: "Quotation from supplier ABC" (optional)

Response:
{
  "quotation": {
    "_id": "quotation-id",
    "status": "DRAFT",
    "lineItems": [...],
    "totals": {
      "itemsSubTotal": 10000,
      "totalTax": 1800,
      "grandTotal": 11800
    },
    "ocrMeta": {
      "provider": "google_vision",
      "durationMs": 2500,
      "rawTextPreview": "..."
    }
  },
  "summary": {
    "totalItemsFound": 5,
    "itemsMatched": 4,
    "averageConfidence": 0.85,
    "processingTimeMs": 3200
  }
}
```

#### List Quotations
```http
GET /quotations?status=DRAFT&page=1&limit=10
Authorization: Bearer <jwt-token>

Response:
{
  "quotations": [...],
  "pagination": {...}
}
```

#### Update Quotation
```http
PATCH /quotations/:id
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "customer": {
    "name": "Updated Customer Name",
    "email": "updated@example.com"
  },
  "notes": "Updated notes"
}
```

#### Add Line Item
```http
POST /quotations/:id/items
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "name": "New Item",
  "qty": 2,
  "unitPrice": 5000,
  "gstPercent": 18
}
```

#### Update Line Item
```http
PATCH /quotations/:id/items/:index
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "qty": 3,
  "unitPrice": 4500
}
```

#### Finalize Quotation
```http
POST /quotations/:id/finalize
Authorization: Bearer <jwt-token>

Response:
{
  "quotation": {
    "_id": "quotation-id",
    "status": "FINAL",
    "totals": {
      "itemsSubTotal": 15000,
      "totalTax": 2700,
      "grandTotal": 17700
    }
  }
}
```

## 📊 Excel Import Template

For bulk product import, use an Excel file with these columns:

| sku     | name           | description        | unit | basePrice | gstPercent | isActive |
|---------|----------------|--------------------|------|-----------|------------|----------|
| LAP001  | Dell Laptop    | Gaming laptop      | pcs  | 75000     | 18         | TRUE     |
| MON001  | Samsung Monitor| 24 inch monitor    | pcs  | 15000     | 18         | TRUE     |
| KEY001  | Wireless Keyboard| Bluetooth keyboard| pcs  | 2500      | 18         | TRUE     |

**Column Requirements:**
- **sku**: Optional, but must be unique if provided
- **name**: Required, product name
- **basePrice**: Required, price without tax
- **description**: Optional, product description
- **unit**: Optional, defaults to "pcs"
- **gstPercent**: Optional, defaults to 0
- **isActive**: Optional, defaults to TRUE

## 🧪 Testing

### Run Tests
```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run with coverage
npm run test:coverage
```

### Test Categories
- **Unit Tests**: Individual service and utility functions
- **Integration Tests**: API endpoints with test database
- **OCR Tests**: Mock Google Vision API responses

## 🔧 Configuration

### OCR Settings

The system supports fine-tuning OCR behavior:

```typescript
// In src/modules/ocr/parsing/lineitem.parser.ts
export class LineItemParser {
  // Adjust confidence thresholds
  private readonly highConfidenceThreshold = 0.8;
  private readonly mediumConfidenceThreshold = 0.5;
  
  // Customize regex patterns for your use case
  private readonly qtyPatterns = [
    /(\d+(?:\.\d+)?)\s*(?:x|×|qty|quantity|nos?|pcs?|pieces?)\s*/i,
    // Add more patterns
  ];
}
```

### Matching Algorithm

Customize product matching in `matching.service.ts`:

```typescript
export class MatchingService {
  private readonly exactSkuThreshold = 1.0;
  private readonly fuzzyNameThreshold = 0.88; // Adjust for stricter/looser matching
  private readonly minNameLength = 3;
}
```

## 🐳 Docker Deployment

### Using Docker Compose

```yaml
# docker-compose.yml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "8080:8080"
    environment:
      - MONGODB_URI=mongodb://mongo:27017/quote_ai
    volumes:
      - ./uploads:/app/uploads
      - ./your-service-account-key.json:/app/key.json
    depends_on:
      - mongo

  mongo:
    image: mongo:5.0
    volumes:
      - mongo_data:/data/db

volumes:
  mongo_data:
```

```bash
docker-compose up -d
```

## 🚨 Error Handling

The system includes comprehensive error handling:

- **Validation Errors**: 400 with field-specific messages
- **Authentication Errors**: 401 for invalid credentials
- **Authorization Errors**: 403 for insufficient permissions
- **Not Found Errors**: 404 for missing resources
- **Rate Limiting**: 429 when limits exceeded
- **Server Errors**: 500 with sanitized error messages

Example error response:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [
      {
        "field": "basePrice",
        "message": "Base price must be a positive number"
      }
    ]
  }
}
```

## 📈 Performance Considerations

### Database Indexing
- Products: Text index on name, unique index on SKU
- Quotations: Index on status and creation date
- Users: Unique index on email

### File Processing
- Files are processed asynchronously
- Large PDFs are processed page by page
- Configurable timeouts prevent hanging requests

### Caching
- Consider adding Redis for frequently accessed products
- Cache Google Vision API results for reprocessing

## 🔒 Security Features

- **JWT Authentication**: Secure token-based authentication
- **Rate Limiting**: Prevents abuse of endpoints
- **File Validation**: Strict file type and size checking
- **Input Sanitization**: All inputs are validated and sanitized
- **Environment Variables**: Sensitive data stored securely

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/new-feature`
3. Commit changes: `git commit -m 'Add new feature'`
4. Push to branch: `git push origin feature/new-feature`
5. Submit a pull request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Email: support@yourcompany.com

## 🗺️ Roadmap

- [ ] PDF generation for final quotations
- [ ] Webhook notifications
- [ ] Multi-language OCR support
- [ ] Advanced product categorization
- [ ] Audit logging
- [ ] API rate limiting by user
- [ ] Cloud storage integration (AWS S3, Azure Blob)
- [ ] Real-time processing status updates

---

**Built with ❤️ using Node.js, TypeScript, MongoDB, and Google Cloud Vision API**
