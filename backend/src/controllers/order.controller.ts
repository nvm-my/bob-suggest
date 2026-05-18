import { Response } from 'express';
import { validationResult } from 'express-validator';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { query, queryOne, execute, transaction } from '../config/database';
import { logger } from '../utils/logger';

interface Order {
  id: number;
  account_id: number;
  instrument_id: number;
  order_type: string;
  side: string;
  quantity: number;
  filled_quantity: number;
  price: number | null;
  stop_price: number | null;
  limit_price: number | null;
  time_in_force: string;
  status: string;
  average_fill_price: number | null;
  commission: number;
  notes: string | null;
  submitted_at: string | null;
  filled_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Create a new order
 */
export const createOrder = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const {
    accountId,
    instrumentId,
    orderType,
    side,
    quantity,
    price,
    stopPrice,
    limitPrice,
    timeInForce = 'day',
    notes
  } = req.body;

  // Verify account belongs to user
  const account = await queryOne<{ id: number; user_id: number; balance: number; available_balance: number }>(
    'SELECT id, user_id, balance, available_balance FROM accounts WHERE id = ? AND is_active = 1',
    [accountId]
  );

  if (!account || account.user_id !== req.user.id) {
    throw new AppError('Account not found or access denied', 404);
  }

  // Verify instrument exists and is tradable
  const instrument = await queryOne<{ id: number; symbol: string; is_tradable: number }>(
    'SELECT id, symbol, is_tradable FROM instruments WHERE id = ? AND is_active = 1',
    [instrumentId]
  );

  if (!instrument || !instrument.is_tradable) {
    throw new AppError('Instrument not found or not tradable', 404);
  }

  // Validate order type specific requirements
  if (orderType === 'limit' && !price) {
    throw new AppError('Limit price is required for limit orders', 400);
  }
  if (orderType === 'stop' && !stopPrice) {
    throw new AppError('Stop price is required for stop orders', 400);
  }
  if (orderType === 'stop_limit' && (!stopPrice || !limitPrice)) {
    throw new AppError('Stop price and limit price are required for stop-limit orders', 400);
  }

  // Check if user has sufficient balance (for buy orders)
  if (side === 'buy') {
    const estimatedCost = (price || 0) * quantity;
    if (estimatedCost > account.available_balance) {
      throw new AppError('Insufficient balance', 400);
    }
  }

  // Check if user has sufficient position (for sell orders)
  if (side === 'sell') {
    const position = await queryOne<{ quantity: number }>(
      'SELECT quantity FROM positions WHERE account_id = ? AND instrument_id = ?',
      [accountId, instrumentId]
    );

    if (!position || position.quantity < quantity) {
      throw new AppError('Insufficient position to sell', 400);
    }
  }

  // Create order
  const result = await execute(
    `INSERT INTO orders (
      account_id, instrument_id, order_type, side, quantity, 
      price, stop_price, limit_price, time_in_force, status, notes, submitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [
      accountId,
      instrumentId,
      orderType,
      side,
      quantity,
      price || null,
      stopPrice || null,
      limitPrice || null,
      timeInForce,
      'submitted',
      notes || null
    ]
  );

  logger.info('Order created:', {
    orderId: result.lastID,
    userId: req.user.id,
    accountId,
    instrumentId,
    orderType,
    side,
    quantity
  });

  // Get created order
  const order = await queryOne<Order>(
    'SELECT * FROM orders WHERE id = ?',
    [result.lastID]
  );

  if (!order) {
    throw new AppError('Failed to create order', 500);
  }

  res.status(201).json({
    success: true,
    data: formatOrder(order)
  });
};

/**
 * Get user's orders
 */
export const getOrders = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const {
    accountId,
    status,
    instrumentId,
    page = 1,
    limit = 20
  } = req.query;

  const offset = (Number(page) - 1) * Number(limit);

  // Build query
  let sql = `
    SELECT o.*, i.symbol, i.name as instrument_name, a.account_number
    FROM orders o
    LEFT JOIN instruments i ON o.instrument_id = i.id
    LEFT JOIN accounts a ON o.account_id = a.id
    WHERE a.user_id = ?
  `;
  const params: any[] = [req.user.id];

  if (accountId) {
    sql += ` AND o.account_id = ?`;
    params.push(accountId);
  }

  if (status) {
    sql += ` AND o.status = ?`;
    params.push(status);
  }

  if (instrumentId) {
    sql += ` AND o.instrument_id = ?`;
    params.push(instrumentId);
  }

  // Get total count
  const countSql = sql.replace(
    'SELECT o.*, i.symbol, i.name as instrument_name, a.account_number',
    'SELECT COUNT(*) as total'
  );
  const countResult = await queryOne<{ total: number }>(countSql, params);
  const total = countResult?.total || 0;

  // Add pagination
  sql += ` ORDER BY o.created_at DESC LIMIT ? OFFSET ?`;
  params.push(Number(limit), offset);

  const orders = await query<Order & { symbol: string; instrument_name: string; account_number: string }>(sql, params);

  res.json({
    success: true,
    data: {
      orders: orders.map(formatOrder),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / Number(limit))
      }
    }
  });
};

/**
 * Get order by ID
 */
export const getOrderById = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;

  const order = await queryOne<Order & { symbol: string; instrument_name: string; account_number: string; user_id: number }>(
    `
    SELECT o.*, i.symbol, i.name as instrument_name, a.account_number, a.user_id
    FROM orders o
    LEFT JOIN instruments i ON o.instrument_id = i.id
    LEFT JOIN accounts a ON o.account_id = a.id
    WHERE o.id = ?
    `,
    [id]
  );

  if (!order) {
    throw new AppError('Order not found', 404);
  }

  // Verify order belongs to user
  if (order.user_id !== req.user.id) {
    throw new AppError('Access denied', 403);
  }

  res.json({
    success: true,
    data: formatOrder(order)
  });
};

/**
 * Cancel an order
 */
export const cancelOrder = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;

  // Get order
  const order = await queryOne<Order & { user_id: number }>(
    `
    SELECT o.*, a.user_id
    FROM orders o
    LEFT JOIN accounts a ON o.account_id = a.id
    WHERE o.id = ?
    `,
    [id]
  );

  if (!order) {
    throw new AppError('Order not found', 404);
  }

  // Verify order belongs to user
  if (order.user_id !== req.user.id) {
    throw new AppError('Access denied', 403);
  }

  // Check if order can be cancelled
  if (!['pending', 'submitted', 'partial'].includes(order.status)) {
    throw new AppError('Order cannot be cancelled', 400);
  }

  // Cancel order
  await execute(
    'UPDATE orders SET status = ?, cancelled_at = CURRENT_TIMESTAMP WHERE id = ?',
    ['cancelled', id]
  );

  logger.info('Order cancelled:', {
    orderId: id,
    userId: req.user.id
  });

  res.json({
    success: true,
    message: 'Order cancelled successfully'
  });
};

/**
 * Get order executions
 */
export const getOrderExecutions = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;

  // Verify order belongs to user
  const order = await queryOne<{ user_id: number }>(
    `
    SELECT a.user_id
    FROM orders o
    LEFT JOIN accounts a ON o.account_id = a.id
    WHERE o.id = ?
    `,
    [id]
  );

  if (!order) {
    throw new AppError('Order not found', 404);
  }

  if (order.user_id !== req.user.id) {
    throw new AppError('Access denied', 403);
  }

  // Get executions
  const executions = await query(
    `
    SELECT *
    FROM order_executions
    WHERE order_id = ?
    ORDER BY execution_time DESC
    `,
    [id]
  );

  res.json({
    success: true,
    data: executions
  });
};

/**
 * Format order for response
 */
const formatOrder = (order: any) => ({
  id: order.id,
  accountId: order.account_id,
  accountNumber: order.account_number,
  instrumentId: order.instrument_id,
  symbol: order.symbol,
  instrumentName: order.instrument_name,
  orderType: order.order_type,
  side: order.side,
  quantity: order.quantity,
  filledQuantity: order.filled_quantity,
  price: order.price,
  stopPrice: order.stop_price,
  limitPrice: order.limit_price,
  timeInForce: order.time_in_force,
  status: order.status,
  averageFillPrice: order.average_fill_price,
  commission: order.commission,
  notes: order.notes,
  submittedAt: order.submitted_at,
  filledAt: order.filled_at,
  cancelledAt: order.cancelled_at,
  createdAt: order.created_at,
  updatedAt: order.updated_at
});
