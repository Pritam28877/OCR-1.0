#!/usr/bin/env node
import { connectToDatabase } from './db/connect';
import { AuthService } from './modules/auth/auth.service';
import Product from './db/models/Product';
import { appConfig } from './config/env';
import { appLogger } from './common/logger';

async function seedDatabase(): Promise<void> {
  try {
    console.log('🌱 Starting database seeding...');

    // Connect to database
    console.log('📡 Connecting to database...');
    await connectToDatabase();

    // Seed admin user
    console.log('👤 Seeding admin user...');
    const authService = new AuthService();
    await authService.ensureAdminExists(
      appConfig.ADMIN_EMAIL,
      appConfig.ADMIN_PASSWORD
    );

    // Seed sample products (optional)
    console.log('📦 Seeding sample products...');
    await seedSampleProducts();

    console.log('✅ Database seeding completed successfully!');
    console.log('\n📋 Summary:');
    console.log(`   👤 Admin user: ${appConfig.ADMIN_EMAIL}`);
    console.log(`   🔑 Admin password: ${appConfig.ADMIN_PASSWORD}`);
    console.log(`   🌐 API URL: http://localhost:${appConfig.PORT}`);
    console.log('\n🚀 You can now start the application with: npm run dev');

  } catch (error) {
    console.error('❌ Database seeding failed:', error);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

async function seedSampleProducts(): Promise<void> {
  const sampleProducts = [
    {
      sku: 'LAP001',
      name: 'Dell Inspiron 15 Laptop',
      description: '15.6-inch laptop with Intel Core i5, 8GB RAM, 512GB SSD',
      unit: 'pcs',
      basePrice: 45000,
      gstPercent: 18,
      isActive: true,
    },
    {
      sku: 'MON001',
      name: 'Samsung 24-inch LED Monitor',
      description: 'Full HD 1920x1080 LED monitor with HDMI connectivity',
      unit: 'pcs',
      basePrice: 12000,
      gstPercent: 18,
      isActive: true,
    },
    {
      sku: 'KEY001',
      name: 'Logitech Wireless Keyboard',
      description: 'MX Keys wireless keyboard with backlight',
      unit: 'pcs',
      basePrice: 8500,
      gstPercent: 18,
      isActive: true,
    },
    {
      sku: 'MOU001',
      name: 'Logitech MX Master 3 Mouse',
      description: 'Advanced wireless mouse with precision scroll wheel',
      unit: 'pcs',
      basePrice: 7500,
      gstPercent: 18,
      isActive: true,
    },
    {
      sku: 'CAB001',
      name: 'USB-C Charging Cable',
      description: '2-meter USB-C to USB-C charging cable',
      unit: 'pcs',
      basePrice: 800,
      gstPercent: 18,
      isActive: true,
    },
    {
      sku: 'HDD001',
      name: 'Seagate 1TB External HDD',
      description: 'Portable external hard drive with USB 3.0',
      unit: 'pcs',
      basePrice: 4500,
      gstPercent: 18,
      isActive: true,
    },
    {
      sku: 'RAM001',
      name: '16GB DDR4 RAM',
      description: 'Corsair Vengeance 16GB DDR4 3200MHz memory module',
      unit: 'pcs',
      basePrice: 6500,
      gstPercent: 18,
      isActive: true,
    },
    {
      sku: 'SSD001',
      name: 'Samsung 500GB NVMe SSD',
      description: 'High-speed NVMe M.2 SSD for laptops and desktops',
      unit: 'pcs',
      basePrice: 5500,
      gstPercent: 18,
      isActive: true,
    },
    {
      sku: 'PWR001',
      name: '65W USB-C Power Adapter',
      description: 'Universal USB-C power adapter for laptops',
      unit: 'pcs',
      basePrice: 2500,
      gstPercent: 18,
      isActive: true,
    },
    {
      sku: 'SPK001',
      name: 'JBL Bluetooth Speaker',
      description: 'Portable wireless Bluetooth speaker with bass',
      unit: 'pcs',
      basePrice: 3500,
      gstPercent: 18,
      isActive: true,
    },
  ];

  // Check if products already exist
  const existingProductCount = await Product.countDocuments();
  
  if (existingProductCount > 0) {
    console.log(`   ⚠️  Found ${existingProductCount} existing products, skipping sample product seeding.`);
    return;
  }

  try {
    // Insert sample products
    await Product.insertMany(sampleProducts);
    console.log(`   ✅ Created ${sampleProducts.length} sample products`);
  } catch (error) {
    console.log('   ⚠️  Some products may already exist, continuing...');
  }
}

// Command line interface
if (require.main === module) {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
🌱 OCR Quotation Backend Database Seeder

Usage: npm run seed [options]

Options:
  --help, -h     Show this help message

Environment Variables:
  ADMIN_EMAIL    Admin user email (required)
  ADMIN_PASSWORD Admin user password (required)
  MONGODB_URI    MongoDB connection string

Examples:
  npm run seed
  ADMIN_EMAIL=admin@mycompany.com ADMIN_PASSWORD=mypassword npm run seed

This script will:
  1. Connect to the MongoDB database
  2. Create an admin user with the provided credentials
  3. Seed sample products for testing (if none exist)

Make sure to set your environment variables in .env file or directly.
    `);
    process.exit(0);
  }

  // Validate required environment variables
  if (!appConfig.ADMIN_EMAIL) {
    console.error('❌ ADMIN_EMAIL environment variable is required');
    console.log('   Set it in your .env file or run: ADMIN_EMAIL=admin@example.com npm run seed');
    process.exit(1);
  }

  if (!appConfig.ADMIN_PASSWORD) {
    console.error('❌ ADMIN_PASSWORD environment variable is required');
    console.log('   Set it in your .env file or run: ADMIN_PASSWORD=yourpassword npm run seed');
    process.exit(1);
  }

  seedDatabase();
}
