import { z } from 'zod';
import { config as loadDotenv } from 'dotenv';

// Load environment variables from .env file
loadDotenv();

const envSchema = z.object({
  // Server Configuration
  PORT: z.string().transform((val) => parseInt(val, 10)).pipe(z.number().int().positive()).default('8080'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Database
  MONGODB_URI: z.string().min(1, 'MongoDB URI is required').default('mongodb://localhost:27017/quote_ai'),

  // Authentication (optional for development)
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long').default('development_jwt_secret_change_in_production_min_32_chars'),
  ADMIN_EMAIL: z.string().email('ADMIN_EMAIL must be a valid email address').default('admin@example.com'),
  ADMIN_PASSWORD: z.string().min(8, 'ADMIN_PASSWORD must be at least 8 characters long').default('admin123'),

  // File Storage
  UPLOAD_DIR: z.string().default('./uploads'),

  // OCR Configuration
  OCR_PROVIDER: z.enum(['google_vision', 'local_tesseract']).default('google_vision'),
  OCR_LANGS: z.string().default('en'),
  
  // Google Cloud Configuration
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
  GOOGLE_CLOUD_PROJECT_ID: z.string().optional(),

  // CORS
  CORS_ORIGIN: z.string().url().default('http://localhost:3000'),

  // Logging
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  // Rate Limiting
  RATE_LIMIT_MAX: z.string().transform((val) => parseInt(val, 10)).pipe(z.number().int().positive()).default('100'),
  RATE_LIMIT_WINDOW_MS: z.string().transform((val) => parseInt(val, 10)).pipe(z.number().int().positive()).default('60000'),
});

export type EnvConfig = z.infer<typeof envSchema>;

// Parse and validate environment variables
const parseEnv = (): EnvConfig => {
  try {
    return envSchema.parse(process.env);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const errorMessages = error.errors.map(
        (err) => `${err.path.join('.')}: ${err.message}`
      );
      throw new Error(
        `Environment validation failed:\n${errorMessages.join('\n')}`
      );
    }
    throw error;
  }
};

export const config = parseEnv();

// Configuration object with computed values
export const appConfig = {
  ...config,
  
  // Database options
  mongodb: {
    uri: config.MONGODB_URI,
    options: {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    },
  },

  // JWT options
  jwt: {
    secret: config.JWT_SECRET,
    expiresIn: '24h',
    algorithm: 'HS256' as const,
  },

  // File upload options
  upload: {
    dir: config.UPLOAD_DIR,
    maxFileSize: 15 * 1024 * 1024, // 15MB
    allowedMimeTypes: [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'image/bmp',
      'image/tiff',
      'application/pdf',
    ],
  },

  // OCR options
  ocr: {
    provider: config.OCR_PROVIDER,
    languages: config.OCR_LANGS.split(',').map(lang => lang.trim()),
    timeout: 30000, // 30 seconds
  },

  // Google Cloud options
  googleCloud: {
    projectId: config.GOOGLE_CLOUD_PROJECT_ID,
    keyFilename: config.GOOGLE_APPLICATION_CREDENTIALS,
  },

  // Rate limiting options
  rateLimit: {
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW_MS,
  },

  // CORS options
  cors: {
    origin: config.CORS_ORIGIN,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  },

  // Logging options
  logger: {
    level: config.LOG_LEVEL,
    prettyPrint: config.NODE_ENV === 'development',
  },
} as const;

export default appConfig;
