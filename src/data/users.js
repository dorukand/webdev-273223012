import pool from '../db/db.js';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

export async function findUserByEmail(email) {
  const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  return result.rows[0] || null;
}

export async function findUserById(id) {
  const result = await pool.query('SELECT id, email, role, created_at FROM users WHERE id = $1', [id]);
  return result.rows[0] || null;
}

export async function findUserByGoogleSub(googleSub) {
  const result = await pool.query('SELECT * FROM users WHERE google_sub = $1', [googleSub]);
  return result.rows[0] || null;
}

export async function linkGoogleAccount(userId, googleSub) {
  try {
    const result = await pool.query(
      'UPDATE users SET google_sub = $2 WHERE id = $1 AND google_sub IS NULL RETURNING id, email, role, google_sub, created_at',
      [userId, googleSub]
    );
    return result.rows[0] || null;
  } catch (err) {
    if (err.code === '23505') {
      return null;
    }
    throw err;
  }
}

export async function createGoogleUser(email, googleSub) {
  const randomPassword = crypto.randomBytes(32).toString('hex');
  const passwordHash = await bcrypt.hash(randomPassword, 10);
  try {
    const result = await pool.query(
      'INSERT INTO users (email, password_hash, role, google_sub) VALUES ($1, $2, $3, $4) RETURNING id, email, role, google_sub, created_at',
      [email, passwordHash, 'student', googleSub]
    );
    return result.rows[0];
  } catch (err) {
    if (err.code === '23505') {
      return null;
    }
    throw err;
  }
}
