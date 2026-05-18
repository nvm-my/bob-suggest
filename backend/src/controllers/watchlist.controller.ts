import { Response } from 'express';
import { validationResult } from 'express-validator';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { query, queryOne, execute } from '../config/database';
import { logger } from '../utils/logger';

interface Watchlist {
  id: number;
  user_id: number;
  name: string;
  description: string | null;
  is_default: number;
  created_at: string;
  updated_at: string;
}

/**
 * Get user's watchlists
 */
export const getWatchlists = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const watchlists = await query<Watchlist & { item_count: number }>(
    `
    SELECT 
      w.*,
      COUNT(wi.id) as item_count
    FROM watchlists w
    LEFT JOIN watchlist_items wi ON w.id = wi.watchlist_id
    WHERE w.user_id = ?
    GROUP BY w.id
    ORDER BY w.is_default DESC, w.created_at DESC
    `,
    [req.user.id]
  );

  res.json({
    success: true,
    data: watchlists.map(w => ({
      id: w.id,
      name: w.name,
      description: w.description,
      isDefault: Boolean(w.is_default),
      itemCount: w.item_count,
      createdAt: w.created_at,
      updatedAt: w.updated_at
    }))
  });
};

/**
 * Create a new watchlist
 */
export const createWatchlist = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { name, description, isDefault = false } = req.body;

  // If setting as default, unset other defaults
  if (isDefault) {
    await execute(
      'UPDATE watchlists SET is_default = 0 WHERE user_id = ?',
      [req.user.id]
    );
  }

  const result = await execute(
    'INSERT INTO watchlists (user_id, name, description, is_default) VALUES (?, ?, ?, ?)',
    [req.user.id, name, description || null, isDefault ? 1 : 0]
  );

  logger.info('Watchlist created:', {
    watchlistId: result.lastID,
    userId: req.user.id,
    name
  });

  const watchlist = await queryOne<Watchlist>(
    'SELECT * FROM watchlists WHERE id = ?',
    [result.lastID]
  );

  res.status(201).json({
    success: true,
    data: {
      id: watchlist!.id,
      name: watchlist!.name,
      description: watchlist!.description,
      isDefault: Boolean(watchlist!.is_default),
      createdAt: watchlist!.created_at,
      updatedAt: watchlist!.updated_at
    }
  });
};

/**
 * Get watchlist by ID with instruments
 */
export const getWatchlistById = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;

  // Get watchlist
  const watchlist = await queryOne<Watchlist>(
    'SELECT * FROM watchlists WHERE id = ? AND user_id = ?',
    [id, req.user.id]
  );

  if (!watchlist) {
    throw new AppError('Watchlist not found', 404);
  }

  // Get instruments in watchlist with latest market data
  const instruments = await query(
    `
    SELECT 
      wi.id as item_id,
      wi.notes,
      wi.added_at,
      i.id as instrument_id,
      i.symbol,
      i.name,
      i.instrument_type,
      e.code as exchange_code,
      md.last_price,
      md.bid_price,
      md.ask_price,
      md.volume,
      md.close_price,
      ((md.last_price - md.close_price) / md.close_price * 100) as change_percent
    FROM watchlist_items wi
    LEFT JOIN instruments i ON wi.instrument_id = i.id
    LEFT JOIN exchanges e ON i.exchange_id = e.id
    LEFT JOIN (
      SELECT instrument_id, last_price, bid_price, ask_price, volume, close_price
      FROM market_data
      WHERE (instrument_id, timestamp) IN (
        SELECT instrument_id, MAX(timestamp)
        FROM market_data
        GROUP BY instrument_id
      )
    ) md ON i.id = md.instrument_id
    WHERE wi.watchlist_id = ?
    ORDER BY wi.added_at DESC
    `,
    [id]
  );

  res.json({
    success: true,
    data: {
      id: watchlist.id,
      name: watchlist.name,
      description: watchlist.description,
      isDefault: Boolean(watchlist.is_default),
      instruments,
      createdAt: watchlist.created_at,
      updatedAt: watchlist.updated_at
    }
  });
};

/**
 * Update watchlist
 */
export const updateWatchlist = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;
  const { name, description, isDefault } = req.body;

  // Verify watchlist belongs to user
  const watchlist = await queryOne<Watchlist>(
    'SELECT * FROM watchlists WHERE id = ? AND user_id = ?',
    [id, req.user.id]
  );

  if (!watchlist) {
    throw new AppError('Watchlist not found', 404);
  }

  const updates: string[] = [];
  const params: any[] = [];

  if (name !== undefined) {
    updates.push('name = ?');
    params.push(name);
  }
  if (description !== undefined) {
    updates.push('description = ?');
    params.push(description);
  }
  if (isDefault !== undefined) {
    // If setting as default, unset other defaults
    if (isDefault) {
      await execute(
        'UPDATE watchlists SET is_default = 0 WHERE user_id = ? AND id != ?',
        [req.user.id, id]
      );
    }
    updates.push('is_default = ?');
    params.push(isDefault ? 1 : 0);
  }

  if (updates.length === 0) {
    throw new AppError('No fields to update', 400);
  }

  params.push(id);

  await execute(
    `UPDATE watchlists SET ${updates.join(', ')} WHERE id = ?`,
    params
  );

  logger.info('Watchlist updated:', { watchlistId: id, userId: req.user.id });

  res.json({
    success: true,
    message: 'Watchlist updated successfully'
  });
};

/**
 * Delete watchlist
 */
export const deleteWatchlist = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;

  // Verify watchlist belongs to user
  const watchlist = await queryOne<Watchlist>(
    'SELECT * FROM watchlists WHERE id = ? AND user_id = ?',
    [id, req.user.id]
  );

  if (!watchlist) {
    throw new AppError('Watchlist not found', 404);
  }

  // Delete watchlist (cascade will delete items)
  await execute('DELETE FROM watchlists WHERE id = ?', [id]);

  logger.info('Watchlist deleted:', { watchlistId: id, userId: req.user.id });

  res.json({
    success: true,
    message: 'Watchlist deleted successfully'
  });
};

/**
 * Add instrument to watchlist
 */
export const addInstrumentToWatchlist = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id } = req.params;
  const { instrumentId, notes } = req.body;

  // Verify watchlist belongs to user
  const watchlist = await queryOne<Watchlist>(
    'SELECT * FROM watchlists WHERE id = ? AND user_id = ?',
    [id, req.user.id]
  );

  if (!watchlist) {
    throw new AppError('Watchlist not found', 404);
  }

  // Verify instrument exists
  const instrument = await queryOne(
    'SELECT id FROM instruments WHERE id = ? AND is_active = 1',
    [instrumentId]
  );

  if (!instrument) {
    throw new AppError('Instrument not found', 404);
  }

  // Check if already in watchlist
  const existing = await queryOne(
    'SELECT id FROM watchlist_items WHERE watchlist_id = ? AND instrument_id = ?',
    [id, instrumentId]
  );

  if (existing) {
    throw new AppError('Instrument already in watchlist', 409);
  }

  // Add to watchlist
  await execute(
    'INSERT INTO watchlist_items (watchlist_id, instrument_id, notes) VALUES (?, ?, ?)',
    [id, instrumentId, notes || null]
  );

  logger.info('Instrument added to watchlist:', {
    watchlistId: id,
    instrumentId,
    userId: req.user.id
  });

  res.status(201).json({
    success: true,
    message: 'Instrument added to watchlist'
  });
};

/**
 * Remove instrument from watchlist
 */
export const removeInstrumentFromWatchlist = async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const { id, instrumentId } = req.params;

  // Verify watchlist belongs to user
  const watchlist = await queryOne<Watchlist>(
    'SELECT * FROM watchlists WHERE id = ? AND user_id = ?',
    [id, req.user.id]
  );

  if (!watchlist) {
    throw new AppError('Watchlist not found', 404);
  }

  // Remove from watchlist
  const result = await execute(
    'DELETE FROM watchlist_items WHERE watchlist_id = ? AND instrument_id = ?',
    [id, instrumentId]
  );

  if (result.changes === 0) {
    throw new AppError('Instrument not found in watchlist', 404);
  }

  logger.info('Instrument removed from watchlist:', {
    watchlistId: id,
    instrumentId,
    userId: req.user.id
  });

  res.json({
    success: true,
    message: 'Instrument removed from watchlist'
  });
};
