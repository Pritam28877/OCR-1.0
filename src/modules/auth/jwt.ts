import jwt from 'jsonwebtoken';
import { appConfig } from '../../config/env';
import { FastifyRequest, FastifyReply } from 'fastify';
import User, { IUser } from '../../db/models/User';

export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
  iat?: number;
  exp?: number;
}

export class JwtService {
  static generateToken(user: IUser): string {
    const payload: JwtPayload = {
      userId: (user._id as any).toString(),
      email: user.email,
      role: user.role,
    };

    return jwt.sign(payload, appConfig.jwt.secret, {
      expiresIn: appConfig.jwt.expiresIn,
      algorithm: appConfig.jwt.algorithm,
    });
  }

  static verifyToken(token: string): JwtPayload {
    try {
      return jwt.verify(token, appConfig.jwt.secret, {
        algorithms: [appConfig.jwt.algorithm],
      }) as JwtPayload;
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new Error('Invalid token');
      }
      if (error instanceof jwt.TokenExpiredError) {
        throw new Error('Token expired');
      }
      throw new Error('Token verification failed');
    }
  }

  static extractTokenFromHeader(authHeader?: string): string | null {
    if (!authHeader) {
      return null;
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return null;
    }

    return parts[1] || null;
  }
}

// Fastify middleware for JWT authentication
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    const token = JwtService.extractTokenFromHeader(request.headers.authorization);
    
    if (!token) {
      return reply.status(401).send({
        error: {
          code: 'MISSING_TOKEN',
          message: 'Authorization token is required',
        },
      });
    }

    const payload = JwtService.verifyToken(token);
    
    // Verify user still exists and is active
    const user = await User.findById(payload.userId);
    if (!user) {
      return reply.status(401).send({
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User associated with token not found',
        },
      });
    }

    // Attach user info to request
    (request as any).user = {
      id: payload.userId,
      email: payload.email,
      role: payload.role,
    };

  } catch (error) {
    const message = error instanceof Error ? error.message : 'Authentication failed';
    
    return reply.status(401).send({
      error: {
        code: 'INVALID_TOKEN',
        message,
      },
    });
  }
}

// Middleware specifically for admin-only routes
export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  // First ensure user is authenticated
  await requireAuth(request, reply);
  
  // If authentication failed, stop here
  if (reply.sent) {
    return;
  }

  const user = (request as any).user;
  
  if (user.role !== 'ADMIN') {
    return reply.status(403).send({
      error: {
        code: 'INSUFFICIENT_PERMISSIONS',
        message: 'Admin access required',
      },
    });
  }
}

// Type declaration for request user is handled in the middleware
