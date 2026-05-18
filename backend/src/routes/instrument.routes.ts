import { Router } from 'express';
import { query } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import * as instrumentController from '../controllers/instrument.controller';
import { authenticate, optionalAuth } from '../middleware/auth';

const router = Router();

/**
 * @route   GET /api/v1/instruments
 * @desc    Get all instruments with filtering and pagination
 * @access  Public
 */
router.get(
  '/',
  [
    query('search').optional().trim(),
    query('exchange').optional().trim(),
    query('type').optional().isIn(['stock', 'etf', 'option', 'future', 'forex', 'crypto']),
    query('sector').optional().trim(),
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
  ],
  optionalAuth,
  asyncHandler(instrumentController.getInstruments)
);

/**
 * @route   GET /api/v1/instruments/search
 * @desc    Search instruments (fast search)
 * @access  Public
 */
router.get(
  '/search',
  [
    query('q').notEmpty().withMessage('Search query is required').trim(),
    query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
  ],
  asyncHandler(instrumentController.searchInstruments)
);

/**
 * @route   GET /api/v1/instruments/:id
 * @desc    Get instrument by ID
 * @access  Public
 */
router.get(
  '/:id',
  asyncHandler(instrumentController.getInstrumentById)
);

/**
 * @route   GET /api/v1/instruments/symbol/:symbol
 * @desc    Get instrument by symbol
 * @access  Public
 */
router.get(
  '/symbol/:symbol',
  asyncHandler(instrumentController.getInstrumentBySymbol)
);

export default router;
