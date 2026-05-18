import { Response } from 'express';
import { validationResult } from 'express-validator';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { query, queryOne } from '../config/database';

interface Instrument {
  id: number;
  symbol: string;
  exchange_id: number;
  exchange_code?: string;
  exchange_name?: string;
  name: string;
  instrument_type: string;
  sector: string | null;
  industry: string | null;
  market_cap: number | null;
  isin: string | null;
  cusip: string | null;
  description: string | null;
  is_tradable: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

/**
 * Get all instruments with filtering and pagination
 */
export const getInstruments = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  const {
    search,
    exchange,
    type,
    sector,
    page = 1,
    limit = 20
  } = req.query;

  const offset = (Number(page) - 1) * Number(limit);

  // Build query
  let sql = `
    SELECT 
      i.*,
      e.code as exchange_code,
      e.name as exchange_name
    FROM instruments i
    LEFT JOIN exchanges e ON i.exchange_id = e.id
    WHERE i.is_active = 1
  `;
  const params: any[] = [];

  if (search) {
    sql += ` AND (i.symbol LIKE ? OR i.name LIKE ? OR i.isin LIKE ?)`;
    const searchPattern = `%${search}%`;
    params.push(searchPattern, searchPattern, searchPattern);
  }

  if (exchange) {
    sql += ` AND e.code = ?`;
    params.push(exchange);
  }

  if (type) {
    sql += ` AND i.instrument_type = ?`;
    params.push(type);
  }

  if (sector) {
    sql += ` AND i.sector = ?`;
    params.push(sector);
  }

  // Get total count
  const countSql = sql.replace(
    'SELECT i.*, e.code as exchange_code, e.name as exchange_name',
    'SELECT COUNT(*) as total'
  );
  const countResult = await queryOne<{ total: number }>(countSql, params);
  const total = countResult?.total || 0;

  // Add pagination
  sql += ` ORDER BY i.symbol ASC LIMIT ? OFFSET ?`;
  params.push(Number(limit), offset);

  const instruments = await query<Instrument>(sql, params);

  res.json({
    success: true,
    data: {
      instruments: instruments.map(formatInstrument),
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
 * Search instruments (fast search)
 */
export const searchInstruments = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  const { q, limit = 10 } = req.query;
  const searchPattern = `%${q}%`;

  const instruments = await query<Instrument>(
    `
    SELECT 
      i.*,
      e.code as exchange_code,
      e.name as exchange_name
    FROM instruments i
    LEFT JOIN exchanges e ON i.exchange_id = e.id
    WHERE i.is_active = 1
      AND (
        i.symbol LIKE ? OR 
        i.name LIKE ? OR 
        i.isin LIKE ? OR
        i.cusip LIKE ?
      )
    ORDER BY 
      CASE 
        WHEN i.symbol LIKE ? THEN 1
        WHEN i.name LIKE ? THEN 2
        ELSE 3
      END,
      i.symbol ASC
    LIMIT ?
    `,
    [
      searchPattern,
      searchPattern,
      searchPattern,
      searchPattern,
      `${q}%`,
      `${q}%`,
      Number(limit)
    ]
  );

  res.json({
    success: true,
    data: instruments.map(formatInstrument)
  });
};

/**
 * Get instrument by ID
 */
export const getInstrumentById = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;

  const instrument = await queryOne<Instrument>(
    `
    SELECT 
      i.*,
      e.code as exchange_code,
      e.name as exchange_name,
      e.country as exchange_country,
      e.currency as exchange_currency
    FROM instruments i
    LEFT JOIN exchanges e ON i.exchange_id = e.id
    WHERE i.id = ? AND i.is_active = 1
    `,
    [id]
  );

  if (!instrument) {
    throw new AppError('Instrument not found', 404);
  }

  res.json({
    success: true,
    data: formatInstrument(instrument)
  });
};

/**
 * Get instrument by symbol
 */
export const getInstrumentBySymbol = async (req: AuthRequest, res: Response) => {
  const { symbol } = req.params;
  const { exchange } = req.query;

  let sql = `
    SELECT 
      i.*,
      e.code as exchange_code,
      e.name as exchange_name,
      e.country as exchange_country,
      e.currency as exchange_currency
    FROM instruments i
    LEFT JOIN exchanges e ON i.exchange_id = e.id
    WHERE i.symbol = ? AND i.is_active = 1
  `;
  const params: any[] = [symbol];

  if (exchange) {
    sql += ` AND e.code = ?`;
    params.push(exchange);
  }

  sql += ` LIMIT 1`;

  const instrument = await queryOne<Instrument>(sql, params);

  if (!instrument) {
    throw new AppError('Instrument not found', 404);
  }

  res.json({
    success: true,
    data: formatInstrument(instrument)
  });
};

/**
 * Format instrument for response
 */
const formatInstrument = (instrument: Instrument) => ({
  id: instrument.id,
  symbol: instrument.symbol,
  name: instrument.name,
  type: instrument.instrument_type,
  exchange: {
    id: instrument.exchange_id,
    code: instrument.exchange_code,
    name: instrument.exchange_name
  },
  sector: instrument.sector,
  industry: instrument.industry,
  marketCap: instrument.market_cap,
  isin: instrument.isin,
  cusip: instrument.cusip,
  description: instrument.description,
  isTradable: Boolean(instrument.is_tradable),
  isActive: Boolean(instrument.is_active)
});
