import { Router } from 'express';
import { body, query } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import * as orderController from '../controllers/order.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// All order routes require authentication
router.use(authenticate);

/**
 * @route   POST /api/v1/orders
 * @desc    Create a new order
 * @access  Private
 */
router.post(
  '/',
  [
    body('accountId').isInt().withMessage('Valid account ID is required'),
    body('instrumentId').isInt().withMessage('Valid instrument ID is required'),
    body('orderType').isIn(['market', 'limit', 'stop', 'stop_limit', 'trailing_stop', 'iceberg', 'twap', 'vwap'])
      .withMessage('Invalid order type'),
    body('side').isIn(['buy', 'sell']).withMessage('Side must be buy or sell'),
    body('quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
    body('price').optional().isFloat({ min: 0 }).withMessage('Price must be positive'),
    body('stopPrice').optional().isFloat({ min: 0 }).withMessage('Stop price must be positive'),
    body('limitPrice').optional().isFloat({ min: 0 }).withMessage('Limit price must be positive'),
    body('timeInForce').optional().isIn(['day', 'gtc', 'ioc', 'fok']).withMessage('Invalid time in force')
  ],
  asyncHandler(orderController.createOrder)
);

/**
 * @route   GET /api/v1/orders
 * @desc    Get user's orders
 * @access  Private
 */
router.get(
  '/',
  [
    query('accountId').optional().isInt(),
    query('status').optional().isIn(['pending', 'submitted', 'partial', 'filled', 'cancelled', 'rejected', 'expired']),
    query('instrumentId').optional().isInt(),
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
  ],
  asyncHandler(orderController.getOrders)
);

/**
 * @route   GET /api/v1/orders/:id
 * @desc    Get order by ID
 * @access  Private
 */
router.get(
  '/:id',
  asyncHandler(orderController.getOrderById)
);

/**
 * @route   PUT /api/v1/orders/:id/cancel
 * @desc    Cancel an order
 * @access  Private
 */
router.put(
  '/:id/cancel',
  asyncHandler(orderController.cancelOrder)
);

/**
 * @route   GET /api/v1/orders/:id/executions
 * @desc    Get order executions
 * @access  Private
 */
router.get(
  '/:id/executions',
  asyncHandler(orderController.getOrderExecutions)
);

export default router;
