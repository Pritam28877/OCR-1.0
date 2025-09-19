import mongoose from 'mongoose';
import { appConfig } from '../config/env';

export class DatabaseConnection {
  private static instance: DatabaseConnection;
  private isConnected = false;
  private connectionRetries = 0;
  private readonly maxRetries = 5;
  private readonly retryDelay = 5000; // 5 seconds

  private constructor() {}

  public static getInstance(): DatabaseConnection {
    if (!DatabaseConnection.instance) {
      DatabaseConnection.instance = new DatabaseConnection();
    }
    return DatabaseConnection.instance;
  }

  public async connect(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    try {
      // Configure mongoose settings
      mongoose.set('strictQuery', true);

      // Connect to MongoDB
      await mongoose.connect(appConfig.mongodb.uri, {
        ...appConfig.mongodb.options,
        bufferCommands: false,
      });

      this.isConnected = true;
      this.connectionRetries = 0;

      console.log(`✅ Connected to MongoDB: ${appConfig.mongodb.uri}`);

      // Handle connection events
      mongoose.connection.on('connected', () => {
        console.log('📡 Mongoose connected to MongoDB');
      });

      mongoose.connection.on('error', (error) => {
        console.error('❌ MongoDB connection error:', error);
        this.isConnected = false;
      });

      mongoose.connection.on('disconnected', () => {
        console.log('📡 Mongoose disconnected from MongoDB');
        this.isConnected = false;
        this.handleReconnection();
      });

      // Graceful shutdown handling
      process.on('SIGINT', this.gracefulShutdown);
      process.on('SIGTERM', this.gracefulShutdown);

    } catch (error) {
      console.error('❌ Failed to connect to MongoDB:', error);
      await this.handleConnectionError();
    }
  }

  private async handleConnectionError(): Promise<void> {
    if (this.connectionRetries < this.maxRetries) {
      this.connectionRetries++;
      console.log(`🔄 Retrying database connection... (${this.connectionRetries}/${this.maxRetries})`);
      
      await this.delay(this.retryDelay * this.connectionRetries); // Exponential backoff
      return this.connect();
    } else {
      console.error('💥 Maximum database connection retries reached. Exiting...');
      process.exit(1);
    }
  }

  private async handleReconnection(): Promise<void> {
    if (!this.isConnected && this.connectionRetries < this.maxRetries) {
      console.log('🔄 Attempting to reconnect to MongoDB...');
      await this.delay(this.retryDelay);
      return this.connect();
    }
  }

  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private gracefulShutdown = async (): Promise<void> => {
    console.log('🔄 Gracefully shutting down database connection...');
    try {
      await mongoose.connection.close();
      console.log('✅ Database connection closed');
      process.exit(0);
    } catch (error) {
      console.error('❌ Error during graceful shutdown:', error);
      process.exit(1);
    }
  };

  public async disconnect(): Promise<void> {
    if (this.isConnected) {
      await mongoose.disconnect();
      this.isConnected = false;
    }
  }

  public isConnectionHealthy(): boolean {
    return this.isConnected && mongoose.connection.readyState === 1;
  }

  public getConnectionState(): string {
    const states = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting',
    };
    return states[mongoose.connection.readyState as keyof typeof states] || 'unknown';
  }
}

// Export singleton instance
export const dbConnection = DatabaseConnection.getInstance();

// Helper function for easy connection
export const connectToDatabase = () => dbConnection.connect();
