import { Response } from 'express';
import { validationResult } from 'express-validator';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { query, queryOne } from '../config/database';

interface MarketData {
  id: number;
  instrument_id: number;
  timestamp: string;
  open_price: number | null;
  high_price: number | null;
  low_price: number | null;
  close_price: number | null;
  last_price: number;
  bid_price: number | null;
  ask_price: number | null;
  volume: number;
  bid_size: number | null;
  ask_size: number | null;
}

/**
 * Get real-time quote for a symbol
 */
export const getQuote = async (req: AuthRequest, res: Response) => {
  const { symbol } = req.params;
  const { exchange } = req.query;

  // Get instrument
  let instrumentSql = `
    SELECT i.id, i.symbol, i.name, i.instrument_type, e.code as exchange_code
    FROM instruments i
    LEFT JOIN exchanges e ON i.exchange_id = e.id
    WHERE i.symbol = ? AND i.is_active = 1
  `;
  const instrumentParams: any[] = [symbol];

  if (exchange) {
    instrumentSql += ` AND e.code = ?`;
    instrumentParams.push(exchange);
  }

  instrumentSql += ` LIMIT 1`;

  const instrument = await queryOne<{
    id: number;
    symbol: string;
    name: string;
    instrument_type: string;
    exchange_code: string;
  }>(instrumentSql, instrumentParams);

  if (!instrument) {
    throw new AppError('Instrument not found', 404);
  }

  // Get latest market data
  const marketData = await queryOne<MarketData>(
    `
    SELECT *
    FROM market_data
    WHERE instrument_id = ?
    ORDER BY timestamp DESC
    LIMIT 1
    `,
    [instrument.id]
  );

  if (!marketData) {
    throw new AppError('No market data available', 404);
  }

  // Calculate change
  const change = marketData.close_price && marketData.open_price
    ? marketData.last_price - marketData.close_price
    : 0;
  
  const changePercent = marketData.close_price
    ? (change / marketData.close_price) * 100
    : 0;

  res.json({
    success: true,
    data: {
      symbol: instrument.symbol,
      name: instrument.name,
      type: instrument.instrument_type,
      exchange: instrument.exchange_code,
      lastPrice: marketData.last_price,
      bidPrice: marketData.bid_price,
      askPrice: marketData.ask_price,
      bidSize: marketData.bid_size,
      askSize: marketData.ask_size,
      openPrice: marketData.open_price,
      highPrice: marketData.high_price,
      lowPrice: marketData.low_price,
      closePrice: marketData.close_price,
      volume: marketData.volume,
      change: change.toFixed(2),
      changePercent: changePercent.toFixed(2),
      timestamp: marketData.timestamp
    }
  });
};

/**
 * Get quotes for multiple symbols
 */
export const getQuotes = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  const { symbols } = req.query;
  const symbolList = (symbols as string).split(',').map(s => s.trim()).filter(Boolean);

  if (symbolList.length === 0) {
    throw new AppError('No symbols provided', 400);
  }

  if (symbolList.length > 50) {
    throw new AppError('Maximum 50 symbols allowed', 400);
  }

  // Get instruments
  const placeholders = symbolList.map(() => '?').join(',');
  const instruments = await query<{
    id: number;
    symbol: string;
    name: string;
    instrument_type: string;
    exchange_code: string;
  }>(
    `
    SELECT i.id, i.symbol, i.name, i.instrument_type, e.code as exchange_code
    FROM instruments i
    LEFT JOIN exchanges e ON i.exchange_id = e.id
    WHERE i.symbol IN (${placeholders}) AND i.is_active = 1
    `,
    symbolList
  );

  if (instruments.length === 0) {
    throw new AppError('No instruments found', 404);
  }

  // Get latest market data for all instruments
  const instrumentIds = instruments.map(i => i.id);
  const marketDataList = await query<MarketData & { instrument_id: number }>(
    `
    SELECT md.*
    FROM market_data md
    INNER JOIN (
      SELECT instrument_id, MAX(timestamp) as max_timestamp
      FROM market_data
      WHERE instrument_id IN (${instrumentIds.map(() => '?').join(',')})
      GROUP BY instrument_id
    ) latest ON md.instrument_id = latest.instrument_id AND md.timestamp = latest.max_timestamp
    `,
    instrumentIds
  );

  // Combine data
  const quotes = instruments.map(instrument => {
    const marketData = marketDataList.find(md => md.instrument_id === instrument.id);
    
    if (!marketData) {
      return {
        symbol: instrument.symbol,
        name: instrument.name,
        type: instrument.instrument_type,
        exchange: instrument.exchange_code,
        error: 'No market data available'
      };
    }

    const change = marketData.close_price && marketData.open_price
      ? marketData.last_price - marketData.close_price
      : 0;
    
    const changePercent = marketData.close_price
      ? (change / marketData.close_price) * 100
      : 0;

    return {
      symbol: instrument.symbol,
      name: instrument.name,
      type: instrument.instrument_type,
      exchange: instrument.exchange_code,
      lastPrice: marketData.last_price,
      bidPrice: marketData.bid_price,
      askPrice: marketData.ask_price,
      volume: marketData.volume,
      change: change.toFixed(2),
      changePercent: changePercent.toFixed(2),
      timestamp: marketData.timestamp
    };
  });

  res.json({
    success: true,
    data: quotes
  });
};

/**
 * Get historical data for a symbol
 */
export const getHistoricalData = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  const { symbol } = req.params;
  const { interval = '1d', from, to, limit = 100 } = req.query;

  // Get instrument
  const instrument = await queryOne<{ id: number }>(
    'SELECT id FROM instruments WHERE symbol = ? AND is_active = 1 LIMIT 1',
    [symbol]
  );

  if (!instrument) {
    throw new AppError('Instrument not found', 404);
  }

  // Build query
  let sql = `
    SELECT *
    FROM market_data
    WHERE instrument_id = ?
  `;
  const params: any[] = [instrument.id];

  if (from) {
    sql += ` AND timestamp >= ?`;
    params.push(from);
  }

  if (to) {
    sql += ` AND timestamp <= ?`;
    params.push(to);
  }

  sql += ` ORDER BY timestamp DESC LIMIT ?`;
  params.push(Number(limit));

  const historicalData = await query<MarketData>(sql, params);

  res.json({
    success: true,
    data: {
      symbol,
      interval,
      data: historicalData.map(d => ({
        timestamp: d.timestamp,
        open: d.open_price,
        high: d.high_price,
        low: d.low_price,
        close: d.close_price,
        volume: d.volume
      }))
    }
  });
};

/**
 * Get top movers (gainers/losers/most active)
 */
export const getTopMovers = async (req: AuthRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array()[0].msg, 400);
  }

  const { type = 'gainers', limit = 10 } = req.query;

  let orderBy = '';
  switch (type) {
    case 'gainers':
      orderBy = '((md.last_price - md.close_price) / md.close_price) DESC';
      break;
    case 'losers':
      orderBy = '((md.last_price - md.close_price) / md.close_price) ASC';
      break;
    case 'active':
      orderBy = 'md.volume DESC';
      break;
    default:
      throw new AppError('Invalid type', 400);
  }

  const movers = await query(
    `
    SELECT 
      i.symbol,
      i.name,
      i.instrument_type,
      e.code as exchange_code,
      md.last_price,
      md.close_price,
      md.volume,
      ((md.last_price - md.close_price) / md.close_price * 100) as change_percent
    FROM market_data md
    INNER JOIN (
      SELECT instrument_id, MAX(timestamp) as max_timestamp
      FROM market_data
      GROUP BY instrument_id
    ) latest ON md.instrument_id = latest.instrument_id AND md.timestamp = latest.max_timestamp
    INNER JOIN instruments i ON md.instrument_id = i.id
    LEFT JOIN exchanges e ON i.exchange_id = e.id
    WHERE i.is_active = 1 AND md.close_price > 0
    ORDER BY ${orderBy}
    LIMIT ?
    `,
    [Number(limit)]
  );

  res.json({
    success: true,
    data: movers
  });
};
