import { z } from 'zod';

// Login request schema
export const loginSchema = z.object({
  email: z.string()
    .email('Please provide a valid email address')
    .toLowerCase()
    .trim(),
  password: z.string()
    .min(1, 'Password is required')
    .max(100, 'Password is too long'),
});

export type LoginRequest = z.infer<typeof loginSchema>;

// Login response schema
export const loginResponseSchema = z.object({
  token: z.string(),
  user: z.object({
    _id: z.string(),
    email: z.string(),
    role: z.string(),
    createdAt: z.date(),
    updatedAt: z.date(),
  }),
});

export type LoginResponse = z.infer<typeof loginResponseSchema>;

// User profile response schema
export const userProfileSchema = z.object({
  _id: z.string(),
  email: z.string(),
  role: z.enum(['ADMIN']),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type UserProfile = z.infer<typeof userProfileSchema>;

// Error response schema
export const authErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.object({
      field: z.string(),
      message: z.string(),
    })).optional(),
  }),
});

export type AuthError = z.infer<typeof authErrorSchema>;

// Fastify schema definitions for auto-documentation
export const fastifyAuthSchemas = {
  login: {
    body: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
        email: {
          type: 'string',
          format: 'email',
          description: 'User email address',
        },
        password: {
          type: 'string',
          minLength: 1,
          maxLength: 100,
          description: 'User password',
        },
      },
    },
    response: {
      200: {
        type: 'object',
        properties: {
          token: {
            type: 'string',
            description: 'JWT authentication token',
          },
          user: {
            type: 'object',
            properties: {
              _id: { type: 'string' },
              email: { type: 'string' },
              role: { type: 'string' },
              createdAt: { type: 'string', format: 'date-time' },
              updatedAt: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
      400: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    field: { type: 'string' },
                    message: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
      401: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
  },

  me: {
    response: {
      200: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          email: { type: 'string' },
          role: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      401: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
  },
};
