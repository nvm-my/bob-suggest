import sqlite3 from 'sqlite3';
import { promisify } from 'util';
import path from 'path';
import { logger } from '../utils/logger';

const DATABASE_URL = process.env.DATABASE_URL || path.join(__dirname, '../../../database/trading.db');

let db: sqlite3.Database | null = null;

/**
 * Get database instance
 */
export const getDatabase = (): sqlite3.Database => {
  if (!db) {
    throw new Error('Database not initialized. Call connectDatabase() first.');
  }
  return db;
};

/**
 * Connect to SQLite database
 */
export const connectDatabase = async (): Promise<void> => {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(DATABASE_URL, (err) => {
      if (err) {
        logger.error('Database connection error:', err);
        reject(err);
      } else {
        logger.info(`Connected to database: ${DATABASE_URL}`);
        
        // Enable foreign keys
        db!.run('PRAGMA foreign_keys = ON', (pragmaErr) => {
          if (pragmaErr) {
            logger.error('Failed to enable foreign keys:', pragmaErr);
            reject(pragmaErr);
          } else {
            resolve();
          }
        });
      }
    });
  });
};

/**
 * Close database connection
 */
export const closeDatabase = async (): Promise<void> => {
  return new Promise((resolve, reject) => {
    if (db) {
      db.close((err) => {
        if (err) {
          logger.error('Error closing database:', err);
          reject(err);
        } else {
          logger.info('Database connection closed');
          db = null;
          resolve();
        }
      });
    } else {
      resolve();
    }
  });
};

/**
 * Execute a query with parameters
 */
export const query = async <T = any>(
  sql: string,
  params: any[] = []
): Promise<T[]> => {
  const database = getDatabase();
  const all = promisify(database.all.bind(database));
  
  try {
    const rows = await all(sql, params) as T[];
    return rows;
  } catch (error) {
    logger.error('Query error:', { sql, params, error });
    throw error;
  }
};

/**
 * Execute a query and return first row
 */
export const queryOne = async <T = any>(
  sql: string,
  params: any[] = []
): Promise<T | null> => {
  const database = getDatabase();
  const get = promisify(database.get.bind(database));
  
  try {
    const row = await get(sql, params) as T | undefined;
    return row || null;
  } catch (error) {
    logger.error('Query error:', { sql, params, error });
    throw error;
  }
};

/**
 * Execute an insert/update/delete query
 */
export const execute = async (
  sql: string,
  params: any[] = []
): Promise<{ lastID: number; changes: number }> => {
  const database = getDatabase();
  const run = promisify(database.run.bind(database));
  
  try {
    const result: any = await run(sql, params);
    return {
      lastID: result.lastID,
      changes: result.changes
    };
  } catch (error) {
    logger.error('Execute error:', { sql, params, error });
    throw error;
  }
};

/**
 * Execute multiple queries in a transaction
 */
export const transaction = async (
  queries: Array<{ sql: string; params?: any[] }>
): Promise<void> => {
  const database = getDatabase();
  
  return new Promise((resolve, reject) => {
    database.serialize(() => {
      database.run('BEGIN TRANSACTION', (err) => {
        if (err) {
          reject(err);
          return;
        }
        
        let completed = 0;
        let hasError = false;
        
        queries.forEach((q) => {
          if (hasError) return;
          
          database.run(q.sql, q.params || [], (runErr) => {
            if (runErr && !hasError) {
              hasError = true;
              database.run('ROLLBACK', () => {
                reject(runErr);
              });
              return;
            }
            
            completed++;
            
            if (completed === queries.length && !hasError) {
              database.run('COMMIT', (commitErr) => {
                if (commitErr) {
                  reject(commitErr);
                } else {
                  resolve();
                }
              });
            }
          });
        });
      });
    });
  });
};

export default {
  connectDatabase,
  closeDatabase,
  getDatabase,
  query,
  queryOne,
  execute,
  transaction
};
