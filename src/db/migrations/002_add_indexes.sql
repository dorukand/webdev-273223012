-- Migration 002: Add performance indexes for event registrations and querying
CREATE INDEX IF NOT EXISTS idx_registrations_event_id ON registrations (event_id);
CREATE INDEX IF NOT EXISTS idx_events_date ON events (date);
