import pool from '../db/db.js';

export async function findUserByEmail(email) {
  const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  return result.rows[0] || null;
}

export async function findUserById(id) {
  const result = await pool.query('SELECT id, email, role, created_at FROM users WHERE id = $1', [id]);
  return result.rows[0] || null;
}
