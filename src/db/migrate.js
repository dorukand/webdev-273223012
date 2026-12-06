import pool from './db.js';
import bcrypt from 'bcrypt';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Drop existing tables in reverse order of dependencies if re-running (or keep if desired)
    // For safety in dev/testing, we can create tables if not exists.
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'student',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS events (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        date TIMESTAMP NOT NULL,
        location VARCHAR(255) NOT NULL,
        capacity INTEGER NOT NULL,
        organizer_id INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS registrations (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        event_id INTEGER REFERENCES events(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (user_id, event_id)
      );
    `);

    // Migration 002: Add performance indexes
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const checkRes002 = await client.query('SELECT version FROM schema_migrations WHERE version = $1', ['002_add_indexes']);
    if (checkRes002.rows.length === 0) {
      const sqlPath = path.join(__dirname, 'migrations/002_add_indexes.sql');
      const sql = await fs.readFile(sqlPath, 'utf8');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', ['002_add_indexes']);
    }

    // Migration 003: Add Google OAuth sub column
    const checkRes003 = await client.query('SELECT version FROM schema_migrations WHERE version = $1', ['003_add_google_sub']);
    if (checkRes003.rows.length === 0) {
      const sqlPath = path.join(__dirname, 'migrations/003_add_google_sub.sql');
      const sql = await fs.readFile(sqlPath, 'utf8');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', ['003_add_google_sub']);
    }

    await client.query('COMMIT');
    console.log('Migration completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    throw err;
  } finally {
    client.release();
  }
}

migrate().catch((err) => {
  console.error(err);
  process.exit(1);
}).finally(() => {
  pool.end();
});
