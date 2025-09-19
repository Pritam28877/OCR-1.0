import User, { IUser } from '../../db/models/User';
import { JwtService } from './jwt';
import { LoginRequest, LoginResponse, UserProfile } from './auth.schemas';

export class AuthService {
  async login(loginData: LoginRequest): Promise<LoginResponse> {
    const { email, password } = loginData;

    // Find user by email
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    
    if (!user) {
      throw new Error('Invalid credentials');
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    
    if (!isPasswordValid) {
      throw new Error('Invalid credentials');
    }

    // Generate JWT token
    const token = JwtService.generateToken(user);

    // Return user data without password
    const userResponse: LoginResponse = {
      token,
      user: {
        _id: (user._id as any).toString(),
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    };

    return userResponse;
  }

  async getCurrentUser(userId: string): Promise<UserProfile> {
    const user = await User.findById(userId);
    
    if (!user) {
      throw new Error('User not found');
    }

    return {
      _id: (user._id as any).toString(),
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async createAdminUser(email: string, password: string): Promise<IUser> {
    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    
    if (existingUser) {
      throw new Error('Admin user already exists');
    }

    // Create new admin user
    const user = new User({
      email: email.toLowerCase(),
      passwordHash: password, // Will be hashed by pre-save hook
      role: 'ADMIN',
    });

    await user.save();

    return user;
  }

  async ensureAdminExists(email: string, password: string): Promise<void> {
    try {
      const existingAdmin = await User.findOne({ email: email.toLowerCase() });
      
      if (!existingAdmin) {
        console.log('Creating admin user...');
        await this.createAdminUser(email, password);
        console.log(`✅ Admin user created: ${email}`);
      } else {
        console.log(`✅ Admin user already exists: ${email}`);
      }
    } catch (error) {
      console.error('Error ensuring admin user exists:', error);
      throw error;
    }
  }

  async validateUserExists(userId: string): Promise<boolean> {
    const user = await User.findById(userId);
    return !!user;
  }

  async getUserByEmail(email: string): Promise<IUser | null> {
    return User.findOne({ email: email.toLowerCase() });
  }

  async updateUserLastLogin(userId: string): Promise<void> {
    await User.findByIdAndUpdate(userId, {
      updatedAt: new Date(),
    });
  }

  // Admin management methods
  async changeAdminPassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await User.findById(userId).select('+passwordHash');
    
    if (!user) {
      throw new Error('User not found');
    }

    // Verify current password
    const isCurrentPasswordValid = await user.comparePassword(currentPassword);
    
    if (!isCurrentPasswordValid) {
      throw new Error('Current password is incorrect');
    }

    // Update password
    user.passwordHash = newPassword; // Will be hashed by pre-save hook
    await user.save();
  }

  async updateAdminEmail(userId: string, newEmail: string): Promise<void> {
    // Check if new email is already in use
    const existingUser = await User.findOne({ 
      email: newEmail.toLowerCase(),
      _id: { $ne: userId }
    });
    
    if (existingUser) {
      throw new Error('Email already in use');
    }

    await User.findByIdAndUpdate(userId, {
      email: newEmail.toLowerCase(),
      updatedAt: new Date(),
    });
  }

  // Statistics and monitoring
  async getAuthStats(): Promise<{
    totalUsers: number;
    adminUsers: number;
    lastLoginActivity: Date | null;
  }> {
    const totalUsers = await User.countDocuments();
    const adminUsers = await User.countDocuments({ role: 'ADMIN' });
    
    // Get most recent user update (proxy for login activity)
    const lastActiveUser = await User.findOne()
      .sort({ updatedAt: -1 })
      .select('updatedAt');

    return {
      totalUsers,
      adminUsers,
      lastLoginActivity: lastActiveUser?.updatedAt || null,
    };
  }
}
