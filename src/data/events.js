import pool from '../db/db.js';

export async function getUpcomingEvents() {
  const result = await pool.query(
    'SELECT id, title, description, date, location, capacity, organizer_id, created_at FROM events WHERE date >= NOW() ORDER BY date ASC'
  );
  return result.rows;
}
