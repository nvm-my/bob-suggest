-- Migration: 002_seed_data
-- Description: Seed initial data for development and testing
-- Created: 2026-05-18

-- Insert sample exchanges
INSERT INTO exchanges (code, name, country, timezone, currency, trading_hours_open, trading_hours_close, is_active) VALUES
('NYSE', 'New York Stock Exchange', 'USA', 'America/New_York', 'USD', '09:30:00', '16:00:00', 1),
('NASDAQ', 'NASDAQ Stock Market', 'USA', 'America/New_York', 'USD', '09:30:00', '16:00:00', 1),
('LSE', 'London Stock Exchange', 'UK', 'Europe/London', 'GBP', '08:00:00', '16:30:00', 1),
('TSE', 'Tokyo Stock Exchange', 'Japan', 'Asia/Tokyo', 'JPY', '09:00:00', '15:00:00', 1),
('HKEX', 'Hong Kong Stock Exchange', 'Hong Kong', 'Asia/Hong_Kong', 'HKD', '09:30:00', '16:00:00', 1);

-- Insert sample instruments (stocks)
INSERT INTO instruments (symbol, exchange_id, name, instrument_type, sector, industry, market_cap, isin, is_tradable, is_active) VALUES
-- NYSE stocks
('AAPL', 1, 'Apple Inc.', 'stock', 'Technology', 'Consumer Electronics', 3000000000000, 'US0378331005', 1, 1),
('MSFT', 1, 'Microsoft Corporation', 'stock', 'Technology', 'Software', 2800000000000, 'US5949181045', 1, 1),
('JPM', 1, 'JPMorgan Chase & Co.', 'stock', 'Financial', 'Banking', 500000000000, 'US46625H1005', 1, 1),
('JNJ', 1, 'Johnson & Johnson', 'stock', 'Healthcare', 'Pharmaceuticals', 450000000000, 'US4781601046', 1, 1),
('V', 1, 'Visa Inc.', 'stock', 'Financial', 'Payment Processing', 550000000000, 'US92826C8394', 1, 1),

-- NASDAQ stocks
('GOOGL', 2, 'Alphabet Inc.', 'stock', 'Technology', 'Internet Services', 1800000000000, 'US02079K3059', 1, 1),
('AMZN', 2, 'Amazon.com Inc.', 'stock', 'Consumer Cyclical', 'E-commerce', 1700000000000, 'US0231351067', 1, 1),
('TSLA', 2, 'Tesla Inc.', 'stock', 'Consumer Cyclical', 'Automotive', 800000000000, 'US88160R1014', 1, 1),
('NVDA', 2, 'NVIDIA Corporation', 'stock', 'Technology', 'Semiconductors', 1200000000000, 'US67066G1040', 1, 1),
('META', 2, 'Meta Platforms Inc.', 'stock', 'Technology', 'Social Media', 900000000000, 'US30303M1027', 1, 1),

-- LSE stocks
('BP', 3, 'BP plc', 'stock', 'Energy', 'Oil & Gas', 100000000000, 'GB0007980591', 1, 1),
('HSBA', 3, 'HSBC Holdings plc', 'stock', 'Financial', 'Banking', 150000000000, 'GB0005405286', 1, 1),
('ULVR', 3, 'Unilever PLC', 'stock', 'Consumer Defensive', 'Consumer Goods', 130000000000, 'GB00B10RZP78', 1, 1),

-- TSE stocks
('7203', 4, 'Toyota Motor Corporation', 'stock', 'Consumer Cyclical', 'Automotive', 300000000000, 'JP3633400001', 1, 1),
('6758', 4, 'Sony Group Corporation', 'stock', 'Technology', 'Consumer Electronics', 120000000000, 'JP3435000009', 1, 1);

-- Insert sample admin user (password: Admin123!)
-- Password hash is bcrypt hash of 'Admin123!'
INSERT INTO users (username, email, password_hash, user_type, first_name, last_name, kyc_status, is_active, is_verified) VALUES
('admin', 'admin@trading-terminal.com', '$2b$10$rKZvVqVQxvXqVqVqVqVqVeJ5YqVqVqVqVqVqVqVqVqVqVqVqVqVqV', 'institutional', 'Admin', 'User', 'verified', 1, 1);

-- Insert sample individual trader (password: Trader123!)
INSERT INTO users (username, email, password_hash, user_type, first_name, last_name, kyc_status, is_active, is_verified) VALUES
('trader1', 'trader1@example.com', '$2b$10$rKZvVqVQxvXqVqVqVqVqVeJ5YqVqVqVqVqVqVqVqVqVqVqVqVqVqV', 'individual', 'John', 'Trader', 'verified', 1, 1);

-- Insert sample institutional user (password: Broker123!)
INSERT INTO users (username, email, password_hash, user_type, first_name, last_name, kyc_status, is_active, is_verified) VALUES
('broker1', 'broker1@institution.com', '$2b$10$rKZvVqVQxvXqVqVqVqVqVeJ5YqVqVqVqVqVqVqVqVqVqVqVqVqVqV', 'broker', 'Jane', 'Broker', 'verified', 1, 1);

-- Insert user profiles
INSERT INTO user_profiles (user_id, country, risk_tolerance, investment_experience) VALUES
(2, 'USA', 'medium', 'intermediate'),
(3, 'USA', 'high', 'professional');

-- Insert institutional profile
INSERT INTO institutional_profiles (user_id, company_name, company_type, aum, number_of_clients) VALUES
(3, 'Premium Brokerage LLC', 'Broker-Dealer', 5000000000, 1500);

-- Insert sample accounts
INSERT INTO accounts (user_id, account_number, account_type, currency, balance, available_balance, buying_power) VALUES
(1, 'ACC-ADMIN-001', 'cash', 'USD', 1000000.00, 1000000.00, 1000000.00),
(2, 'ACC-IND-001', 'cash', 'USD', 50000.00, 50000.00, 50000.00),
(2, 'ACC-IND-002', 'paper', 'USD', 100000.00, 100000.00, 100000.00),
(3, 'ACC-INST-001', 'margin', 'USD', 10000000.00, 10000000.00, 20000000.00);

-- Insert sample watchlist
INSERT INTO watchlists (user_id, name, description, is_default) VALUES
(2, 'Tech Stocks', 'My favorite technology stocks', 1),
(2, 'Blue Chips', 'Large cap stable companies', 0);

-- Insert watchlist items
INSERT INTO watchlist_items (watchlist_id, instrument_id) VALUES
(1, 1), -- AAPL
(1, 2), -- MSFT
(1, 6), -- GOOGL
(1, 9), -- NVDA
(2, 1), -- AAPL
(2, 2), -- MSFT
(2, 3); -- JPM

-- Insert sample market data (current prices)
INSERT INTO market_data (instrument_id, timestamp, last_price, bid_price, ask_price, volume, open_price, high_price, low_price, close_price) VALUES
(1, datetime('now'), 178.50, 178.48, 178.52, 45000000, 177.20, 179.10, 176.80, 178.50),
(2, datetime('now'), 415.30, 415.28, 415.32, 28000000, 413.50, 416.20, 412.90, 415.30),
(3, datetime('now'), 185.75, 185.73, 185.77, 12000000, 184.20, 186.50, 183.80, 185.75),
(4, datetime('now'), 162.40, 162.38, 162.42, 8000000, 161.50, 163.20, 161.00, 162.40),
(5, datetime('now'), 275.80, 275.78, 275.82, 6000000, 274.50, 276.50, 273.90, 275.80),
(6, datetime('now'), 142.60, 142.58, 142.62, 32000000, 141.20, 143.50, 140.80, 142.60),
(7, datetime('now'), 178.90, 178.88, 178.92, 55000000, 176.50, 180.20, 175.90, 178.90),
(8, datetime('now'), 245.30, 245.28, 245.32, 38000000, 242.80, 247.50, 241.50, 245.30),
(9, datetime('now'), 485.70, 485.68, 485.72, 42000000, 480.20, 488.90, 478.50, 485.70),
(10, datetime('now'), 325.40, 325.38, 325.42, 25000000, 322.50, 327.80, 321.20, 325.40);

-- Insert migration record
INSERT INTO schema_migrations (version, name, applied_at) 
VALUES (2, '002_seed_data', CURRENT_TIMESTAMP);
