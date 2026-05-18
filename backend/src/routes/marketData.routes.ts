import { Router } from 'express';
import { query } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import * as marketDataController from '../controllers/marketData.controller';
import { optionalAuth } from '../middleware/auth';

const router = Router();

/**
 * @route   GET /api/v1/market-data/quote/:symbol
 * @desc    Get real-time quote for a symbol
 * @access  Public
 */
router.get(
  '/quote/:symbol',
  [
    query('exchange').optional().trim()
  ],
  optionalAuth,
  asyncHandler(marketDataController.getQuote)
);

/**
 * @route   GET /api/v1/market-data/quotes
 * @desc    Get quotes for multiple symbols
 * @access  Public
 */
router.get(
  '/quotes',
  [
    query('symbols').notEmpty().withMessage('Symbols are required')
  ],
  optionalAuth,
  asyncHandler(marketDataController.getQuotes)
);

/**
 * @route   GET /api/v1/market-data/history/:symbol
 * @desc    Get historical data for a symbol
 * @access  Public
 */
router.get(
  '/history/:symbol',
  [
    query('interval').optional().isIn(['1m', '5m', '15m', '30m', '1h', '1d', '1w', '1M']),
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
    query('limit').optional().isInt({ min: 1, max: 1000 }).toInt()
  ],
  optionalAuth,
  asyncHandler(marketDataController.getHistoricalData)
);

/**
 * @route   GET /api/v1/market-data/movers
 * @desc    Get top movers (gainers/losers)
 * @access  Public
 */
router.get(
  '/movers',
  [
    query('type').optional().isIn(['gainers', 'losers', 'active']),
    query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
  ],
  optionalAuth,
  asyncHandler(marketDataController.getTopMovers)
);

export default router;
