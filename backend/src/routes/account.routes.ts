import { Router } from 'express';
import { query } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import * as accountController from '../controllers/account.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

// All account routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/accounts
 * @desc    Get user's accounts
 * @access  Private
 */
router.get(
  '/',
  asyncHandler(accountController.getAccounts)
);

/**
 * @route   GET /api/v1/accounts/:id
 * @desc    Get account by ID
 * @access  Private
 */
router.get(
  '/:id',
  asyncHandler(accountController.getAccountById)
);

/**
 * @route   GET /api/v1/accounts/:id/positions
 * @desc    Get account positions
 * @access  Private
 */
router.get(
  '/:id/positions',
  asyncHandler(accountController.getAccountPositions)
);

/**
 * @route   GET /api/v1/accounts/:id/transactions
 * @desc    Get account transactions
 * @access  Private
 */
router.get(
  '/:id/transactions',
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
  ],
  asyncHandler(accountController.getAccountTransactions)
);

/**
 * @route   GET /api/v1/accounts/:id/performance
 * @desc    Get account performance metrics
 * @access  Private
 */
router.get(
  '/:id/performance',
  asyncHandler(accountController.getAccountPerformance)
);

export default router;
