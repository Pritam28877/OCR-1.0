import { describe, it, expect, beforeEach } from 'vitest';
import { buildApp } from '../app';
import { FastifyInstance } from 'fastify';
import User from '../db/models/User';
import Product from '../db/models/Product';

describe('Products', () => {
  let app: FastifyInstance;
  let authToken: string;

  beforeEach(async () => {
    app = await buildApp();
    await app.ready();

    // Create admin user
    const adminUser = new User({
      email: 'admin@test.com',
      passwordHash: 'testpassword123',
      role: 'ADMIN',
    });
    await adminUser.save();

    // Login to get token
    const loginResponse = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: {
        email: 'admin@test.com',
        password: 'testpassword123',
      },
    });

    const { token } = JSON.parse(loginResponse.body);
    authToken = token;
  });

  describe('POST /products', () => {
    it('should create a new product', async () => {
      const productData = {
        sku: 'TEST001',
        name: 'Test Product',
        description: 'A test product for unit testing',
        unit: 'pcs',
        basePrice: 1000,
        gstPercent: 18,
        isActive: true,
      };

      const response = await app.inject({
        method: 'POST',
        url: '/products',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: productData,
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.name).toBe(productData.name);
      expect(body.sku).toBe(productData.sku);
      expect(body.basePrice).toBe(productData.basePrice);
    });

    it('should fail without authentication', async () => {
      const productData = {
        name: 'Test Product',
        basePrice: 1000,
      };

      const response = await app.inject({
        method: 'POST',
        url: '/products',
        payload: productData,
      });

      expect(response.statusCode).toBe(401);
    });

    it('should fail with invalid data', async () => {
      const productData = {
        name: '', // Invalid: empty name
        basePrice: -100, // Invalid: negative price
      };

      const response = await app.inject({
        method: 'POST',
        url: '/products',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: productData,
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details).toBeDefined();
    });
  });

  describe('GET /products', () => {
    beforeEach(async () => {
      // Create test products
      await Product.create([
        {
          sku: 'PROD001',
          name: 'Product One',
          basePrice: 1000,
          gstPercent: 18,
          isActive: true,
        },
        {
          sku: 'PROD002',
          name: 'Product Two',
          basePrice: 2000,
          gstPercent: 18,
          isActive: true,
        },
        {
          sku: 'PROD003',
          name: 'Inactive Product',
          basePrice: 3000,
          gstPercent: 18,
          isActive: false,
        },
      ]);
    });

    it('should list products with pagination', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/products?page=1&limit=2',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.products).toHaveLength(2);
      expect(body.pagination.page).toBe(1);
      expect(body.pagination.limit).toBe(2);
      expect(body.pagination.total).toBe(3);
    });

    it('should filter by active status', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/products?active=true',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.products).toHaveLength(2);
      body.products.forEach((product: any) => {
        expect(product.isActive).toBe(true);
      });
    });

    it('should search products by name', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/products?search=Product One',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.products).toHaveLength(1);
      expect(body.products[0].name).toBe('Product One');
    });
  });

  describe('PATCH /products/:id', () => {
    it('should update product', async () => {
      // Create a product first
      const product = await Product.create({
        sku: 'UPDATE001',
        name: 'Update Test',
        basePrice: 1000,
        gstPercent: 18,
        isActive: true,
      });

      const updates = {
        name: 'Updated Product Name',
        basePrice: 1500,
      };

      const response = await app.inject({
        method: 'PATCH',
        url: `/products/${product._id}`,
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: updates,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.name).toBe(updates.name);
      expect(body.basePrice).toBe(updates.basePrice);
    });
  });
});
