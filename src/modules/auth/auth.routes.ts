import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { AuthController } from './auth.controller';
import { requireAuth, requireAdmin } from './jwt';
import { fastifyAuthSchemas } from './auth.schemas';

export async function authRoutes(fastify: FastifyInstance, options: FastifyPluginOptions): Promise<void> {
  const authController = new AuthController();

  // Public routes (no authentication required)
  
  // POST /auth/login - User login
  fastify.post('/login', {
    schema: fastifyAuthSchemas.login,
    handler: authController.login.bind(authController),
  });

  // POST /auth/logout - User logout (optional)
  fastify.post('/logout', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            message: { type: 'string' },
          },
        },
      },
    },
    handler: authController.logout.bind(authController),
  });

  // Protected routes (authentication required)

  // GET /auth/me - Get current user profile
  fastify.get('/me', {
    preHandler: [requireAuth],
    schema: fastifyAuthSchemas.me,
    handler: authController.getCurrentUser.bind(authController),
  });

  // POST /auth/change-password - Change user password
  fastify.post('/change-password', {
    preHandler: [requireAuth],
    schema: {
      body: {
        type: 'object',
        required: ['currentPassword', 'newPassword'],
        properties: {
          currentPassword: {
            type: 'string',
            minLength: 1,
            description: 'Current password',
          },
          newPassword: {
            type: 'string',
            minLength: 8,
            description: 'New password (minimum 8 characters)',
          },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            message: { type: 'string' },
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
    handler: authController.changePassword.bind(authController),
  });

  // PUT /auth/profile - Update user profile
  fastify.put('/profile', {
    preHandler: [requireAuth],
    schema: {
      body: {
        type: 'object',
        properties: {
          email: {
            type: 'string',
            format: 'email',
            description: 'New email address',
          },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            message: { type: 'string' },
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
        409: {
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
    handler: authController.updateProfile.bind(authController),
  });

  // Admin-only routes

  // GET /auth/stats - Get authentication statistics
  fastify.get('/stats', {
    preHandler: [requireAdmin],
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            totalUsers: { type: 'number' },
            adminUsers: { type: 'number' },
            lastLoginActivity: { 
              type: ['string', 'null'], 
              format: 'date-time' 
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
        403: {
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
    handler: authController.getAuthStats.bind(authController),
  });
}
