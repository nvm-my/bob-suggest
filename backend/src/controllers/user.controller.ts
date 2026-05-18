import { Response } from 'express';
import { validationResult } from 'express-validator';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { query, queryOne, execute } from '../config/database';
import { logger } from '../utils/logger';

/**
 * Get user profile
 */
export const getUserProfile = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const user = await queryOne(
    `
    SELECT 
      u.id, u.username, u.email, u.user_type, u.first_name, u.last_name,
      u.phone, u.country_code, u.kyc_status, u.is_verified, u.created_at, u.last_login,
      up.date_of_birth, up.address_line1, up.address_line2, up.city, up.state,
      up.postal_code, up.country, up.risk_tolerance, up.investment_experience
    FROM users u
    LEFT JOIN user_profiles up ON u.id = up.user_id
    WHERE u.id = ?
    `,
    [req.user.id]
  );

  if (!user) {
    throw new AppError('User not found', 404);
  }

  res.json({
    success: true,
    data: user
  });
};

/**
 * Update user profile
 */
export const updateUserProfile = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { firstName, lastName, phone, countryCode } = req.body;

  const updates: string[] = [];
  const params: any[] = [];

  if (firstName !== undefined) {
    updates.push('first_name = ?');
    params.push(firstName);
  }
  if (lastName !== undefined) {
    updates.push('last_name = ?');
    params.push(lastName);
  }
  if (phone !== undefined) {
    updates.push('phone = ?');
    params.push(phone);
  }
  if (countryCode !== undefined) {
    updates.push('country_code = ?');
    params.push(countryCode);
  }

  if (updates.length === 0) {
    throw new AppError('No fields to update', 400);
  }

  params.push(req.user.id);

  await execute(
    `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
    params
  );

  logger.info('User profile updated:', { userId: req.user.id });

  res.json({
    success: true,
    message: 'Profile updated successfully'
  });
};

/**
 * Get user settings
 */
export const getUserSettings = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  // For now, return default settings
  // In a real app, you'd have a settings table
  res.json({
    success: true,
    data: {
      notifications: {
        email: true,
        push: true,
        sms: false
      },
      trading: {
        confirmOrders: true,
        defaultTimeInForce: 'day',
        defaultOrderType: 'limit'
      },
      display: {
        theme: 'light',
        language: 'en',
        timezone: 'UTC'
      }
    }
  });
};

/**
 * Update user settings
 */
export const updateUserSettings = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  // In a real app, you'd save these to a settings table
  logger.info('User settings updated:', { userId: req.user.id, settings: req.body });

  res.json({
    success: true,
    message: 'Settings updated successfully'
  });
};
