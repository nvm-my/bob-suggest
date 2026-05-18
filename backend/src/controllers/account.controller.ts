import { Response } from 'express';
import { validationResult } from 'express-validator';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { query, queryOne } from '../config/database';

interface Account {
  id: number;
  user_id: number;
  account_number: string;
  account_type: string;
  currency: string;
  balance: number;
  available_balance: number;
  margin_balance: number;
  buying_power: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface Position {
  id: number;
  account_id: number;
  instrument_id: number;
  quantity: number;
  average_price: number;
  current_price: number | null;
  market_value: number | null;
  unrealized_pnl: number | null;
  realized_pnl: number;
  cost_basis: number | null;
  opened_at: string;
  updated_at: string;
}

/**
 * Get user's accounts
 */
export const getAccounts = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const accounts = await query<Account>(
    'SELECT * FROM accounts WHERE user_id = ? AND is_active = 1 ORDER BY created_at DESC',
    [req.user.id]
  );

  res.json({
    success: true,
    data: accounts.map(formatAccount)
  });
};

/**
 * Get account by ID
 */
export const getAccountById = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;

  const account = await queryOne<Account>(
    'SELECT * FROM accounts WHERE id = ? AND user_id = ? AND is_active = 1',
    [id, req.user.id]
  );

  if (!account) {
    throw new AppError('Account not found', 404);
  }

  res.json({
    success: true,
    data: formatAccount(account)
  });
};

/**
 * Get account positions
 */
export const getAccountPositions = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;

  // Verify account belongs to user
  const account = await queryOne<Account>(
    'SELECT * FROM accounts WHERE id = ? AND user_id = ? AND is_active = 1',
    [id, req.user.id]
  );

  if (!account) {
    throw new AppError('Account not found', 404);
  }

  // Get positions with instrument details and current market data
  const positions = await query<Position & {
    symbol: string;
    instrument_name: string;
    instrument_type: string;
    last_price: number | null;
  }>(
    `
    SELECT 
      p.*,
      i.symbol,
      i.name as instrument_name,
      i.instrument_type,
      md.last_price
    FROM positions p
    LEFT JOIN instruments i ON p.instrument_id = i.id
    LEFT JOIN (
      SELECT instrument_id, last_price
      FROM market_data
      WHERE (instrument_id, timestamp) IN (
        SELECT instrument_id, MAX(timestamp)
        FROM market_data
        GROUP BY instrument_id
      )
    ) md ON p.instrument_id = md.instrument_id
    WHERE p.account_id = ?
    ORDER BY p.market_value DESC
    `,
    [id]
  );

  // Calculate total portfolio value
  const totalValue = positions.reduce((sum, pos) => {
    return sum + (pos.market_value || 0);
  }, 0);

  const totalUnrealizedPnL = positions.reduce((sum, pos) => {
    return sum + (pos.unrealized_pnl || 0);
  }, 0);

  res.json({
    success: true,
    data: {
      positions: positions.map(formatPosition),
      summary: {
        totalValue,
        totalUnrealizedPnL,
        totalRealizedPnL: positions.reduce((sum, pos) => sum + pos.realized_pnl, 0),
        positionCount: positions.length
      }
    }
  });
};

/**
 * Get account transactions
 */
export const getAccountTransactions = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;
  const { page = 1, limit = 20 } = req.query;

  // Verify account belongs to user
  const account = await queryOne<Account>(
    'SELECT * FROM accounts WHERE id = ? AND user_id = ? AND is_active = 1',
    [id, req.user.id]
  );

  if (!account) {
    throw new AppError('Account not found', 404);
  }

  const offset = (Number(page) - 1) * Number(limit);

  // Get total count
  const countResult = await queryOne<{ total: number }>(
    'SELECT COUNT(*) as total FROM transactions WHERE account_id = ?',
    [id]
  );
  const total = countResult?.total || 0;

  // Get transactions
  const transactions = await query(
    `
    SELECT *
    FROM transactions
    WHERE account_id = ?
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
    `,
    [id, Number(limit), offset]
  );

  res.json({
    success: true,
    data: {
      transactions,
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
 * Get account performance metrics
 */
export const getAccountPerformance = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;

  // Verify account belongs to user
  const account = await queryOne<Account>(
    'SELECT * FROM accounts WHERE id = ? AND user_id = ? AND is_active = 1',
    [id, req.user.id]
  );

  if (!account) {
    throw new AppError('Account not found', 404);
  }

  // Get positions summary
  const positionsSummary = await queryOne<{
    total_positions: number;
    total_market_value: number;
    total_unrealized_pnl: number;
    total_realized_pnl: number;
  }>(
    `
    SELECT 
      COUNT(*) as total_positions,
      COALESCE(SUM(market_value), 0) as total_market_value,
      COALESCE(SUM(unrealized_pnl), 0) as total_unrealized_pnl,
      COALESCE(SUM(realized_pnl), 0) as total_realized_pnl
    FROM positions
    WHERE account_id = ?
    `,
    [id]
  );

  // Get orders summary
  const ordersSummary = await query<{ status: string; count: number }>(
    `
    SELECT status, COUNT(*) as count
    FROM orders
    WHERE account_id = ?
    GROUP BY status
    `,
    [id]
  );

  // Calculate total account value
  const totalAccountValue = account.balance + (positionsSummary?.total_market_value || 0);
  
  // Calculate return percentage
  const initialValue = account.balance; // Simplified - should track deposits/withdrawals
  const returnPercentage = initialValue > 0 
    ? ((totalAccountValue - initialValue) / initialValue) * 100 
    : 0;

  res.json({
    success: true,
    data: {
      accountValue: totalAccountValue,
      cashBalance: account.balance,
      availableBalance: account.available_balance,
      buyingPower: account.buying_power,
      positionsValue: positionsSummary?.total_market_value || 0,
      unrealizedPnL: positionsSummary?.total_unrealized_pnl || 0,
      realizedPnL: positionsSummary?.total_realized_pnl || 0,
      totalPnL: (positionsSummary?.total_unrealized_pnl || 0) + (positionsSummary?.total_realized_pnl || 0),
      returnPercentage: returnPercentage.toFixed(2),
      positionsCount: positionsSummary?.total_positions || 0,
      orders: ordersSummary.reduce((acc, item) => {
        acc[item.status] = item.count;
        return acc;
      }, {} as Record<string, number>)
    }
  });
};

/**
 * Format account for response
 */
const formatAccount = (account: Account) => ({
  id: account.id,
  accountNumber: account.account_number,
  accountType: account.account_type,
  currency: account.currency,
  balance: account.balance,
  availableBalance: account.available_balance,
  marginBalance: account.margin_balance,
  buyingPower: account.buying_power,
  isActive: Boolean(account.is_active),
  createdAt: account.created_at,
  updatedAt: account.updated_at
});

/**
 * Format position for response
 */
const formatPosition = (position: any) => ({
  id: position.id,
  accountId: position.account_id,
  instrumentId: position.instrument_id,
  symbol: position.symbol,
  instrumentName: position.instrument_name,
  instrumentType: position.instrument_type,
  quantity: position.quantity,
  averagePrice: position.average_price,
  currentPrice: position.last_price || position.current_price,
  marketValue: position.market_value,
  unrealizedPnL: position.unrealized_pnl,
  realizedPnL: position.realized_pnl,
  costBasis: position.cost_basis,
  returnPercentage: position.cost_basis && position.market_value
    ? (((position.market_value - position.cost_basis) / position.cost_basis) * 100).toFixed(2)
    : '0.00',
  openedAt: position.opened_at,
  updatedAt: position.updated_at
});
