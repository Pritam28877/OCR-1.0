# OCR Quotation Backend - Documentation Guide

This directory contains comprehensive documentation for the OCR Quotation Backend API.

## 📚 Documentation Files

### 1. **API_DOCUMENTATION.md**
**Complete technical reference** - Formal API specification with:
- ✅ All endpoints with full request/response schemas
- ✅ Authentication and authorization details  
- ✅ Data models and validation rules
- ✅ Error codes and handling
- ✅ File upload specifications
- ✅ Configuration and setup instructions

**Use this for:** Understanding API structure, integration planning, reference lookup

### 2. **API_EXAMPLES.md** 
**Practical usage examples** - Ready-to-use curl commands and workflows:
- ✅ Complete authentication flow
- ✅ Product management examples
- ✅ OCR processing workflows
- ✅ Quotation management scenarios
- ✅ Error handling examples
- ✅ End-to-end testing scripts

**Use this for:** Quick start, testing, development, and integration examples

### 3. **openapi.yaml**
**OpenAPI 3.0 specification** - Machine-readable API definition:
- ✅ Swagger/OpenAPI compatible
- ✅ Can be imported into API testing tools
- ✅ Supports code generation
- ✅ Interactive documentation

**Use this for:** Tool integration, automated testing, code generation

---

## 🚀 Quick Start Guide

### Step 1: Setup Environment
```bash
# Copy environment template
cp .env.example .env

# Configure required variables
MONGODB_URI=mongodb://localhost:27017/ocr-quotations
JWT_SECRET=your-secure-secret-here
GOOGLE_APPLICATION_CREDENTIALS=./service-account-key.json
GOOGLE_CLOUD_PROJECT_ID=your-project-id
```

### Step 2: Install and Run
```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Or start production server
npm run build
npm start
```

### Step 3: Test API
```bash
# Health check
curl http://localhost:8080/health

# Get API information
curl http://localhost:8080/
```

### Step 4: Authenticate
```bash
# Login (update credentials as needed)
curl -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "password123"}'

# Save the returned token
export JWT_TOKEN="your-jwt-token-here"
```

---

## 🛠️ Using the Documentation

### For Frontend Developers
1. **Start with** `API_DOCUMENTATION.md` to understand data structures
2. **Reference** `API_EXAMPLES.md` for request/response examples  
3. **Use** `openapi.yaml` to generate TypeScript types or API client

### For Backend Developers
1. **Review** `API_DOCUMENTATION.md` for endpoint specifications
2. **Test** endpoints using examples from `API_EXAMPLES.md`
3. **Import** `openapi.yaml` into Postman or similar tools

### For QA/Testing
1. **Use** `API_EXAMPLES.md` for test case creation
2. **Reference** error scenarios in `API_DOCUMENTATION.md`
3. **Import** `openapi.yaml` into testing frameworks

---

## 📋 API Overview

### Core Features
- **Authentication:** JWT-based with admin-only access
- **Products:** Full CRUD with Excel import/export
- **OCR Processing:** Google Vision API integration  
- **Quotations:** Draft/Final workflow with line item management
- **File Upload:** Multi-format support with validation

### Key Endpoints
| Endpoint | Purpose |
|----------|---------|
| `POST /auth/login` | Get authentication token |
| `GET /products` | List/search products |
| `POST /products/import/excel` | Bulk product import |
| `POST /ocr/ingest` | Process files for OCR |
| `GET /quotations` | List quotations |
| `POST /quotations/:id/finalize` | Finalize quotations |

### Supported File Types
- **Images:** JPEG, PNG, GIF, WebP, BMP, TIFF
- **Documents:** PDF  
- **Excel:** XLSX, XLS (for product import)
- **Max Size:** 10MB per file

---

## 🔧 Integration Examples

### React/TypeScript Frontend
```typescript
// Generate types from OpenAPI spec
npm install -g @openapitools/openapi-generator-cli
openapi-generator-cli generate -i openapi.yaml -g typescript-axios -o ./src/api

// Use generated client
import { DefaultApi } from './api';
const api = new DefaultApi();
```

### Python Backend Integration  
```python
# Use requests with examples from API_EXAMPLES.md
import requests

# Login
response = requests.post('http://localhost:8080/auth/login', 
                        json={'email': 'admin@example.com', 'password': 'password123'})
token = response.json()['token']

# Use token for authenticated requests
headers = {'Authorization': f'Bearer {token}'}
products = requests.get('http://localhost:8080/products', headers=headers)
```

### Postman Collection
1. Import `openapi.yaml` into Postman
2. Set up environment variables:
   - `base_url`: `http://localhost:8080`
   - `jwt_token`: (obtained from login)
3. Use pre-request scripts to automatically set authorization headers

---

## 🐛 Troubleshooting

### Common Issues

**Authentication Errors (401)**
- Ensure JWT token is valid and not expired (24h lifetime)
- Check Authorization header format: `Bearer <token>`

**File Upload Errors (413/415)**
- Check file size (max 10MB) and supported formats
- Ensure correct Content-Type: `multipart/form-data`

**Validation Errors (400)**
- Review request schemas in `API_DOCUMENTATION.md`
- Check required fields and data types

**OCR Processing Failures**
- Verify Google Cloud credentials and project ID
- Ensure image quality is sufficient for text recognition
- Check supported file formats and sizes

### Debug Steps
1. **Check API health:** `GET /health`
2. **Verify authentication:** `GET /auth/me`  
3. **Review error details:** All errors include `code`, `message`, and `details`
4. **Check logs:** Server logs contain detailed error information

---

## 📞 Support

For additional help:
- **API Issues:** Check error responses and codes in `API_DOCUMENTATION.md`
- **Usage Examples:** Follow workflows in `API_EXAMPLES.md`
- **Integration:** Use `openapi.yaml` for tool compatibility

---

**Happy coding! 🎉**
