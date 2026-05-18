import { Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { query, queryOne, execute } from '../config/database';
import { logger } from '../utils/logger';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
const JWT_EXPIRY = process.env.JWT_EXPIRY || '1h';
const REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || 'your-refresh-secret';
const REFRESH_TOKEN_EXPIRY = process.env.REFRESH_TOKEN_EXPIRY || '7d';
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '10');

interface User {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  user_type: string;
  first_name: string | null;
  last_name: string | null;
  is_active: number;
  is_verified: number;
  kyc_status: string;
}

/**
 * Generate JWT tokens
 */
const generateTokens = (user: User) => {
  const payload = {
    id: user.id,
    username: user.username,
    email: user.email,
    userType: user.user_type
  };

  const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRY });
  const refreshToken = jwt.sign(payload, REFRESH_TOKEN_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRY });

  return { accessToken, refreshToken };
};

/**
 * Register a new user
 */
export const register = async (req: AuthRequest, res: Response) => {
  // Validate request
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  const { username, email, password, userType, firstName, lastName } = req.body;

  // Check if user already exists
  const existingUser = await queryOne<User>(
    'SELECT id FROM users WHERE username = ? OR email = ?',
    [username, email]
  );

  if (existingUser) {
    throw new AppError('Username or email already exists', 409);
  }

  // Hash password
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  // Insert user
  const result = await execute(
    `INSERT INTO users (username, email, password_hash, user_type, first_name, last_name)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [username, email, passwordHash, userType, firstName || null, lastName || null]
  );

  logger.info('User registered:', { userId: result.lastID, username, email, userType });

  // Get created user
  const user = await queryOne<User>(
    'SELECT id, username, email, user_type, first_name, last_name FROM users WHERE id = ?',
    [result.lastID]
  );

  if (!user) {
    throw new AppError('Failed to create user', 500);
  }

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user);

  // Store refresh token in sessions
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

  await execute(
    `INSERT INTO sessions (user_id, token, refresh_token, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [user.id, accessToken, refreshToken, req.ip, req.get('user-agent'), expiresAt.toISOString()]
  );

  res.status(201).json({
    success: true,
    data: {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        userType: user.user_type,
        firstName: user.first_name,
        lastName: user.last_name
      },
      accessToken,
      refreshToken
    }
  });
};

/**
 * Login user
 */
export const login = async (req: AuthRequest, res: Response) => {
  // Validate request
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  const { username, password } = req.body;

  // Find user
  const user = await queryOne<User>(
    'SELECT * FROM users WHERE username = ? OR email = ?',
    [username, username]
  );

  if (!user) {
    throw new AppError('Invalid credentials', 401);
  }

  // Check if user is active
  if (!user.is_active) {
    throw new AppError('Account is inactive', 403);
  }

  // Verify password
  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    throw new AppError('Invalid credentials', 401);
  }

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user);

  // Store refresh token in sessions
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  await execute(
    `INSERT INTO sessions (user_id, token, refresh_token, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [user.id, accessToken, refreshToken, req.ip, req.get('user-agent'), expiresAt.toISOString()]
  );

  // Update last login
  await execute('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);

  logger.info('User logged in:', { userId: user.id, username: user.username });

  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        userType: user.user_type,
        firstName: user.first_name,
        lastName: user.last_name
      },
      accessToken,
      refreshToken
    }
  });
};

/**
 * Refresh access token
 */
export const refreshToken = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  const { refreshToken } = req.body;

  try {
    // Verify refresh token
    const decoded = jwt.verify(refreshToken, REFRESH_TOKEN_SECRET) as {
      id: number;
      username: string;
      email: string;
      userType: string;
    };

    // Check if session exists
    const session = await queryOne<{ user_id: number }>(
      'SELECT user_id FROM sessions WHERE refresh_token = ? AND expires_at > datetime("now")',
      [refreshToken]
    );

    if (!session) {
      throw new AppError('Invalid or expired refresh token', 401);
    }

    // Get user
    const user = await queryOne<User>(
      'SELECT * FROM users WHERE id = ? AND is_active = 1',
      [decoded.id]
    );

    if (!user) {
      throw new AppError('User not found or inactive', 401);
    }

    // Generate new tokens
    const tokens = generateTokens(user);

    // Update session
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await execute(
      'UPDATE sessions SET token = ?, refresh_token = ?, expires_at = ? WHERE refresh_token = ?',
      [tokens.accessToken, tokens.refreshToken, expiresAt.toISOString(), refreshToken]
    );

    res.json({
      success: true,
      data: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken
      }
    });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw new AppError('Invalid refresh token', 401);
    }
    if (error instanceof jwt.TokenExpiredError) {
      throw new AppError('Refresh token expired', 401);
    }
    throw error;
  }
};

/**
 * Logout user
 */
export const logout = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const authHeader = req.headers.authorization;
  const token = authHeader?.substring(7);

  // Delete session
  await execute('DELETE FROM sessions WHERE token = ?', [token]);

  logger.info('User logged out:', { userId: req.user.id });

  res.json({
    success: true,
    message: 'Logged out successfully'
  });
};

/**
 * Get current user
 */
export const getCurrentUser = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const user = await queryOne<User>(
    `SELECT id, username, email, user_type, first_name, last_name, 
            phone, country_code, kyc_status, is_verified, created_at, last_login
     FROM users WHERE id = ?`,
    [req.user.id]
  );

  if (!user) {
    throw new AppError('User not found', 404);
  }

  res.json({
    success: true,
    data: {
      id: user.id,
      username: user.username,
      email: user.email,
      userType: user.user_type,
      firstName: user.first_name,
      lastName: user.last_name,
      kycStatus: user.kyc_status,
      isVerified: user.is_verified
    }
  });
};

/**
 * Change password
 */
export const changePassword = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { currentPassword, newPassword } = req.body;

  // Get user with password
  const user = await queryOne<User>(
    'SELECT * FROM users WHERE id = ?',
    [req.user.id]
  );

  if (!user) {
    throw new AppError('User not found', 404);
  }

  // Verify current password
  const isPasswordValid = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isPasswordValid) {
    throw new AppError('Current password is incorrect', 401);
  }

  // Hash new password
  const newPasswordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  // Update password
  await execute(
    'UPDATE users SET password_hash = ? WHERE id = ?',
    [newPasswordHash, req.user.id]
  );

  // Invalidate all sessions
  await execute('DELETE FROM sessions WHERE user_id = ?', [req.user.id]);

  logger.info('Password changed:', { userId: req.user.id });

  res.json({
    success: true,
    message: 'Password changed successfully. Please login again.'
  });
};
