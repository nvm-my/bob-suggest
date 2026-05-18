import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError, asyncHandler } from './errorHandler';
import { queryOne } from '../config/database';
import { logger } from '../utils/logger';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

export interface AuthRequest extends Request {
  user?: {
    id: number;
    username: string;
    email: string;
    userType: 'individual' | 'institutional' | 'broker';
  };
}

/**
 * Verify JWT token and attach user to request
 */
export const authenticate = asyncHandler(
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    // Get token from header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('No token provided', 401);
    }

    const token = authHeader.substring(7);

    try {
      // Verify token
      const decoded = jwt.verify(token, JWT_SECRET) as {
        id: number;
        username: string;
        email: string;
        userType: string;
      };

      // Check if user exists and is active
      const user = await queryOne<{
        id: number;
        username: string;
        email: string;
        user_type: string;
        is_active: number;
      }>(
        'SELECT id, username, email, user_type, is_active FROM users WHERE id = ?',
        [decoded.id]
      );

      if (!user || !user.is_active) {
        throw new AppError('User not found or inactive', 401);
      }

      // Attach user to request
      req.user = {
        id: user.id,
        username: user.username,
        email: user.email,
        userType: user.user_type as 'individual' | 'institutional' | 'broker'
      };

      next();
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new AppError('Invalid token', 401);
      }
      if (error instanceof jwt.TokenExpiredError) {
        throw new AppError('Token expired', 401);
      }
      throw error;
    }
  }
);

/**
 * Check if user has required user type
 */
export const authorize = (...allowedTypes: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    if (!allowedTypes.includes(req.user.userType)) {
      logger.warn('Unauthorized access attempt:', {
        userId: req.user.id,
        userType: req.user.userType,
        requiredTypes: allowedTypes,
        path: req.path
      });
      throw new AppError('Insufficient permissions', 403);
    }

    next();
  };
};

/**
 * Optional authentication - doesn't fail if no token
 */
export const optionalAuth = asyncHandler(
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.substring(7);

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as {
        id: number;
        username: string;
        email: string;
        userType: string;
      };

      const user = await queryOne<{
        id: number;
        username: string;
        email: string;
        user_type: string;
        is_active: number;
      }>(
        'SELECT id, username, email, user_type, is_active FROM users WHERE id = ?',
        [decoded.id]
      );

      if (user && user.is_active) {
        req.user = {
          id: user.id,
          username: user.username,
          email: user.email,
          userType: user.user_type as 'individual' | 'institutional' | 'broker'
        };
      }
    } catch (error) {
      // Silently fail for optional auth
      logger.debug('Optional auth failed:', error);
    }

    next();
  }
);
