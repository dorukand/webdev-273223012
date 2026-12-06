-- Migration 003: Add nullable unique google_sub column for Google OAuth
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255) UNIQUE;
