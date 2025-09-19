import { describe, it, expect, beforeEach } from 'vitest';
import { buildApp } from '../app';
import { FastifyInstance } from 'fastify';
import User from '../db/models/User';

describe('Authentication', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp();
    await app.ready();

    // Create admin user for testing
    const adminUser = new User({
      email: 'admin@test.com',
      passwordHash: 'testpassword123',
      role: 'ADMIN',
    });
    await adminUser.save();
  });

  describe('POST /auth/login', () => {
    it('should login with valid credentials', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'admin@test.com',
          password: 'testpassword123',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.token).toBeDefined();
      expect(body.user.email).toBe('admin@test.com');
      expect(body.user.role).toBe('ADMIN');
    });

    it('should fail with invalid credentials', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'admin@test.com',
          password: 'wrongpassword',
        },
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('should fail with invalid email format', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'invalid-email',
          password: 'testpassword123',
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /auth/me', () => {
    it('should return user profile with valid token', async () => {
      // First login to get token
      const loginResponse = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'admin@test.com',
          password: 'testpassword123',
        },
      });

      const { token } = JSON.parse(loginResponse.body);

      // Then get profile
      const response = await app.inject({
        method: 'GET',
        url: '/auth/me',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.email).toBe('admin@test.com');
      expect(body.role).toBe('ADMIN');
    });

    it('should fail without token', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/auth/me',
      });

      expect(response.statusCode).toBe(401);
    });
  });
});
