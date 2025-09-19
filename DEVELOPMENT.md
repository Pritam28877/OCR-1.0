# Development Guide

This document provides detailed information for developers working on the OCR Quotation Backend.

## 🏗️ Architecture Overview

The application follows a modular architecture with clear separation of concerns:

```
src/
├── app.ts                 # Main Fastify application
├── config/                # Environment and configuration
├── db/                    # Database connection and models
├── modules/               # Feature modules (Auth, Products, OCR, Quotations)
├── common/                # Shared utilities and helpers
└── tests/                 # Test files
```

### Key Design Patterns

- **Modular Architecture**: Each feature (auth, products, quotations, OCR) is a separate module
- **Layered Architecture**: Controllers → Services → Models
- **Dependency Injection**: Services are injected into controllers
- **Error Handling**: Centralized error handling with custom error classes
- **Validation**: Zod schemas for request/response validation
- **Logging**: Structured logging with Pino

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- MongoDB 4.4+
- Google Cloud Project with Vision API enabled

### Setup Steps

1. **Install Dependencies**
```bash
npm install
```

2. **Environment Configuration**
```bash
cp env.example .env
# Edit .env with your configuration
```

3. **Google Cloud Setup**
```bash
# Download service account key from Google Cloud Console
# Place it in your project directory
# Update GOOGLE_APPLICATION_CREDENTIALS in .env
```

4. **Database Setup**
```bash
# Start MongoDB (if running locally)
mongod

# Seed database with admin user and sample data
npm run seed
```

5. **Start Development Server**
```bash
npm run dev
```

The server will start on `http://localhost:8080`

## 🧪 Testing

### Running Tests
```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run with coverage
vitest run --coverage
```

### Test Structure
- Unit tests for services and utilities
- Integration tests for API endpoints
- In-memory MongoDB for isolated testing

### Writing Tests
```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { buildApp } from '../app';

describe('Feature', () => {
  let app: FastifyInstance;
  let authToken: string;

  beforeEach(async () => {
    app = await buildApp();
    await app.ready();
    // Setup test data
  });

  it('should do something', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/endpoint',
      headers: { authorization: `Bearer ${authToken}` },
    });

    expect(response.statusCode).toBe(200);
  });
});
```

## 📝 Code Style and Standards

### TypeScript Configuration
- Strict mode enabled
- No implicit any
- Exact optional property types
- Path aliases for imports (`@/modules/*`)

### Linting and Formatting
```bash
# Lint code
npm run lint

# Fix linting issues
npm run lint:fix

# Format code
npm run format
```

### Code Organization

#### Controllers
- Handle HTTP requests and responses
- Validate input using Zod schemas
- Call services for business logic
- Handle errors gracefully

```typescript
export class ExampleController {
  private service: ExampleService;

  constructor() {
    this.service = new ExampleService();
  }

  async create(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const data = schema.parse(request.body);
      const result = await this.service.create(data);
      reply.status(201).send(result);
    } catch (error) {
      handleError(error, reply);
    }
  }
}
```

#### Services
- Contain business logic
- Interact with database models
- Throw custom errors for different scenarios
- Return formatted responses

```typescript
export class ExampleService {
  async create(data: CreateRequest): Promise<Response> {
    try {
      const item = new Model(data);
      await item.save();
      return this.formatResponse(item);
    } catch (error) {
      throw new BadRequestError('Creation failed');
    }
  }

  private formatResponse(item: any): Response {
    return {
      id: item._id.toString(),
      // ... other fields
    };
  }
}
```

#### Models
- Use Mongoose for MongoDB interactions
- Include validation and indexes
- Add virtual fields and methods where appropriate

```typescript
const schema = new Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [100, 'Name too long']
  }
}, {
  timestamps: true
});

// Indexes
schema.index({ name: 1 });

// Virtual fields
schema.virtual('displayName').get(function() {
  return this.name.toUpperCase();
});

export default model<IModel>('Model', schema);
```

## 🗄️ Database

### MongoDB Models

#### User
- Single admin user authentication
- BCrypt password hashing
- JWT token generation

#### Product
- Product catalog with SKU, pricing, GST
- Text search indexing
- Validation for prices and GST rates

#### Quotation
- Draft and final states
- Line items with automatic total calculations
- OCR metadata tracking

### Indexes
- Unique indexes on SKUs and emails
- Text search indexes on product names
- Compound indexes for common queries

### Migrations
Currently using code-first approach. For schema changes:
1. Update the Mongoose model
2. Create migration script if needed
3. Test with seed data

## 🔧 Configuration

### Environment Variables
See `env.example` for all available options. Key configurations:

- **Database**: `MONGODB_URI`
- **Authentication**: `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`
- **Google Cloud**: `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_CLOUD_PROJECT_ID`
- **Server**: `PORT`, `LOG_LEVEL`, `CORS_ORIGIN`

### Feature Flags
Currently using environment-based configuration. Future versions may include:
- Redis-based feature flags
- Per-user feature toggles
- A/B testing capabilities

## 📊 Monitoring and Logging

### Logging
- Structured logging with Pino
- Request/response logging
- Error logging with stack traces
- OCR processing metrics
- Database operation tracking

### Health Checks
- `GET /health` - Application health
- Database connection status
- OCR provider availability
- Memory and uptime metrics

### Metrics (Future)
Consider adding:
- Prometheus metrics
- Application performance monitoring
- Error rate tracking
- Business metrics (quotations created, etc.)

## 🔐 Security

### Authentication
- JWT tokens with configurable expiration
- BCrypt password hashing (cost factor 12)
- Single admin user model

### Authorization
- Role-based access control (ADMIN only)
- Protected routes with middleware
- Request validation

### Data Protection
- Input sanitization and validation
- File upload restrictions
- Rate limiting on API endpoints
- CORS configuration

### Security Headers
```typescript
// Add security headers in production
fastify.addHook('onSend', async (request, reply) => {
  reply.header('X-Frame-Options', 'DENY');
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('X-XSS-Protection', '1; mode=block');
});
```

## 📈 Performance

### Database Optimization
- Proper indexing on frequently queried fields
- Lean queries where appropriate
- Pagination for large result sets
- Connection pooling

### File Processing
- Stream processing for large files
- Temporary file cleanup
- Configurable upload limits
- Background processing for OCR

### Caching Strategies
Consider implementing:
- Redis for session management
- Product catalog caching
- OCR result caching
- API response caching

## 🚀 Deployment

### Environment Setup
```bash
# Production environment
NODE_ENV=production
PORT=8080
MONGODB_URI=mongodb://production-host:27017/quote_ai
JWT_SECRET=secure-random-secret
```

### Docker Deployment
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist ./dist
EXPOSE 8080
CMD ["node", "dist/app.js"]
```

### Process Management
```bash
# Using PM2
pm2 start dist/app.js --name ocr-backend

# With cluster mode
pm2 start dist/app.js --name ocr-backend -i max
```

### Database Deployment
- Use MongoDB Atlas for managed hosting
- Set up replica sets for high availability
- Configure automated backups
- Monitor performance metrics

## 🐛 Debugging

### Development Debugging
```bash
# Start with debug logging
LOG_LEVEL=debug npm run dev

# Use Node.js inspector
node --inspect-brk dist/app.js
```

### Common Issues

1. **OCR Not Working**
   - Check Google Cloud credentials
   - Verify Vision API is enabled
   - Test with `/ocr/test` endpoint

2. **Database Connection Issues**
   - Verify MongoDB is running
   - Check connection string format
   - Review network access rules

3. **Authentication Problems**
   - Verify JWT secret is set
   - Check token expiration
   - Ensure admin user exists

### Logs Location
- Development: Console output
- Production: Consider log aggregation (ELK stack, etc.)
- Error tracking: Integrate Sentry or similar

## 🔄 API Versioning

Current approach: No versioning (v1 implicit)

Future considerations:
- URL versioning: `/api/v2/products`
- Header versioning: `Accept: application/vnd.api+json;version=2`
- Query parameter: `?version=2`

## 📋 TODO and Future Enhancements

### Short Term
- [ ] PDF generation for quotations
- [ ] Email notifications
- [ ] Audit logging
- [ ] API rate limiting per user

### Medium Term
- [ ] Multi-tenant support
- [ ] Advanced OCR providers (Azure, AWS)
- [ ] Real-time notifications (WebSockets)
- [ ] Advanced search with Elasticsearch

### Long Term
- [ ] Machine learning for better line item matching
- [ ] Mobile app integration
- [ ] Integration with accounting systems
- [ ] Multi-language support

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/new-feature`
3. Write tests for your changes
4. Ensure all tests pass: `npm test`
5. Lint your code: `npm run lint`
6. Commit with descriptive message
7. Push to your fork and create a pull request

### Code Review Checklist
- [ ] Tests written and passing
- [ ] Code follows style guidelines
- [ ] No security vulnerabilities
- [ ] Documentation updated
- [ ] Error handling implemented
- [ ] Logging added where appropriate

## 📞 Support

For development questions:
- Check the README.md first
- Review this development guide
- Look at existing tests for examples
- Create an issue for bugs or feature requests

---

Happy coding! 🚀
