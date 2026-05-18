-- Migration: 000_migration_tracking
-- Description: Create migration tracking table
-- Created: 2026-05-18

-- Schema migrations tracking table
CREATE TABLE IF NOT EXISTS schema_migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version INTEGER UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Insert this migration record
INSERT INTO schema_migrations (version, name, applied_at) 
VALUES (0, '000_migration_tracking', CURRENT_TIMESTAMP);
