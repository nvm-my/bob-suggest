-- Migration: 001_initial_schema
-- Description: Initial database schema setup
-- Created: 2026-05-18

-- This migration creates all the base tables for the trading terminal

-- Run the main schema
.read ../schema.sql

-- Insert migration record
INSERT INTO schema_migrations (version, name, applied_at) 
VALUES (1, '001_initial_schema', CURRENT_TIMESTAMP);
