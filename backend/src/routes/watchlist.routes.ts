import { Router } from 'express';
import { body, query } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import * as watchlistController from '../controllers/watchlist.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

// All watchlist routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/watchlists
 * @desc    Get user's watchlists
 * @access  Private
 */
router.get(
  '/',
  asyncHandler(watchlistController.getWatchlists)
);

/**
 * @route   POST /api/v1/watchlists
 * @desc    Create a new watchlist
 * @access  Private
 */
router.post(
  '/',
  [
    body('name').trim().notEmpty().withMessage('Watchlist name is required').isLength({ max: 100 }),
    body('description').optional().trim(),
    body('isDefault').optional().isBoolean()
  ],
  asyncHandler(watchlistController.createWatchlist)
);

/**
 * @route   GET /api/v1/watchlists/:id
 * @desc    Get watchlist by ID with instruments
 * @access  Private
 */
router.get(
  '/:id',
  asyncHandler(watchlistController.getWatchlistById)
);

/**
 * @route   PUT /api/v1/watchlists/:id
 * @desc    Update watchlist
 * @access  Private
 */
router.put(
  '/:id',
  [
    body('name').optional().trim().isLength({ max: 100 }),
    body('description').optional().trim(),
    body('isDefault').optional().isBoolean()
  ],
  asyncHandler(watchlistController.updateWatchlist)
);

/**
 * @route   DELETE /api/v1/watchlists/:id
 * @desc    Delete watchlist
 * @access  Private
 */
router.delete(
  '/:id',
  asyncHandler(watchlistController.deleteWatchlist)
);

/**
 * @route   POST /api/v1/watchlists/:id/instruments
 * @desc    Add instrument to watchlist
 * @access  Private
 */
router.post(
  '/:id/instruments',
  [
    body('instrumentId').isInt().withMessage('Valid instrument ID is required'),
    body('notes').optional().trim()
  ],
  asyncHandler(watchlistController.addInstrumentToWatchlist)
);

/**
 * @route   DELETE /api/v1/watchlists/:id/instruments/:instrumentId
 * @desc    Remove instrument from watchlist
 * @access  Private
 */
router.delete(
  '/:id/instruments/:instrumentId',
  asyncHandler(watchlistController.removeInstrumentFromWatchlist)
);

export default router;
