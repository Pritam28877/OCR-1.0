import { FastifyRequest, FastifyReply } from 'fastify';
import { AuthService } from './auth.service';
import { loginSchema, LoginRequest } from './auth.schemas';
import { z } from 'zod';

export class AuthController {
  private authService: AuthService;

  constructor() {
    this.authService = new AuthService();
  }

  // POST /auth/login
  async login(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      // Validate request body
      const loginData = loginSchema.parse(request.body);

      // Attempt login
      const result = await this.authService.login(loginData);

      // Update last login timestamp
      await this.authService.updateUserLastLogin(result.user._id);

      reply.status(200).send(result);
    } catch (error) {
      if (error instanceof z.ZodError) {
        // Validation error
        reply.status(400).send({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request data',
            details: error.errors.map(err => ({
              field: err.path.join('.'),
              message: err.message,
            })),
          },
        });
        return;
      }

      if (error instanceof Error) {
        // Authentication failed
        if (error.message === 'Invalid credentials') {
          reply.status(401).send({
            error: {
              code: 'INVALID_CREDENTIALS',
              message: 'Invalid email or password',
            },
          });
          return;
        }
      }

      // Generic server error
      reply.status(500).send({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      });
    }
  }

  // GET /auth/me
  async getCurrentUser(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      // User is attached by the requireAuth middleware
      const userId = (request.user as any)?.id;

      if (!userId) {
        reply.status(401).send({
          error: {
            code: 'UNAUTHORIZED',
            message: 'User not authenticated',
          },
        });
        return;
      }

      const user = await this.authService.getCurrentUser(userId);

      reply.status(200).send(user);
    } catch (error) {
      if (error instanceof Error && error.message === 'User not found') {
        reply.status(404).send({
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found',
          },
        });
        return;
      }

      reply.status(500).send({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      });
    }
  }

  // POST /auth/change-password (protected route)
  async changePassword(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const changePasswordSchema = z.object({
        currentPassword: z.string().min(1, 'Current password is required'),
        newPassword: z.string().min(8, 'New password must be at least 8 characters long'),
      });

      const { currentPassword, newPassword } = changePasswordSchema.parse(request.body);
      const userId = (request.user as any)?.id;

      if (!userId) {
        reply.status(401).send({
          error: {
            code: 'UNAUTHORIZED',
            message: 'User not authenticated',
          },
        });
        return;
      }

      await this.authService.changeAdminPassword(userId, currentPassword, newPassword);

      reply.status(200).send({
        message: 'Password changed successfully',
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        reply.status(400).send({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request data',
            details: error.errors.map(err => ({
              field: err.path.join('.'),
              message: err.message,
            })),
          },
        });
        return;
      }

      if (error instanceof Error) {
        if (error.message === 'Current password is incorrect') {
          reply.status(400).send({
            error: {
              code: 'INCORRECT_PASSWORD',
              message: 'Current password is incorrect',
            },
          });
          return;
        }

        if (error.message === 'User not found') {
          reply.status(404).send({
            error: {
              code: 'USER_NOT_FOUND',
              message: 'User not found',
            },
          });
          return;
        }
      }

      reply.status(500).send({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      });
    }
  }

  // PUT /auth/profile (protected route)
  async updateProfile(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const updateProfileSchema = z.object({
        email: z.string().email().toLowerCase().optional(),
      });

      const updates = updateProfileSchema.parse(request.body);
      const userId = (request.user as any)?.id;

      if (!userId) {
        reply.status(401).send({
          error: {
            code: 'UNAUTHORIZED',
            message: 'User not authenticated',
          },
        });
        return;
      }

      if (updates.email) {
        await this.authService.updateAdminEmail(userId, updates.email);
      }

      const updatedUser = await this.authService.getCurrentUser(userId);

      reply.status(200).send({
        message: 'Profile updated successfully',
        user: updatedUser,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        reply.status(400).send({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request data',
            details: error.errors.map(err => ({
              field: err.path.join('.'),
              message: err.message,
            })),
          },
        });
        return;
      }

      if (error instanceof Error) {
        if (error.message === 'Email already in use') {
          reply.status(409).send({
            error: {
              code: 'EMAIL_IN_USE',
              message: 'Email address is already in use',
            },
          });
          return;
        }

        if (error.message === 'User not found') {
          reply.status(404).send({
            error: {
              code: 'USER_NOT_FOUND',
              message: 'User not found',
            },
          });
          return;
        }
      }

      reply.status(500).send({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      });
    }
  }

  // GET /auth/stats (protected route - admin only)
  async getAuthStats(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const stats = await this.authService.getAuthStats();

      reply.status(200).send(stats);
    } catch (error) {
      reply.status(500).send({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      });
    }
  }

  // POST /auth/logout (optional - client-side token removal is usually sufficient)
  async logout(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    // With JWT, logout is typically handled client-side by removing the token
    // But we can provide an endpoint for consistency
    reply.status(200).send({
      message: 'Logged out successfully',
    });
  }
}
