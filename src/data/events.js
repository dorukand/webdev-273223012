import pool from '../db/db.js';

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getUpcomingEvents() {
  const result = await pool.query(
    'SELECT id, title, description, date, location, capacity, organizer_id, created_at FROM events WHERE date >= NOW() ORDER BY date ASC'
  );
  return result.rows;
}

export async function getEventByIdForUpdate(client, eventId) {
  const result = await client.query(
    'SELECT id, title, description, date, location, capacity, organizer_id FROM events WHERE id = $1 FOR UPDATE',
    [eventId]
  );
  return result.rows[0];
}

export async function getUserById(client, userId) {
  const result = await client.query(
    'SELECT id, email, role FROM users WHERE id = $1',
    [userId]
  );
  return result.rows[0];
}

export async function getRegistrationCount(client, eventId) {
  const result = await client.query(
    'SELECT COUNT(*) as count FROM registrations WHERE event_id = $1',
    [eventId]
  );
  return parseInt(result.rows[0].count, 10);
}

export async function getRegistrationByUserAndEvent(client, userId, eventId) {
  const result = await client.query(
    'SELECT id, user_id, event_id FROM registrations WHERE user_id = $1 AND event_id = $2',
    [userId, eventId]
  );
  return result.rows[0];
}

export async function insertRegistration(client, userId, eventId) {
  const result = await client.query(
    'INSERT INTO registrations (user_id, event_id) VALUES ($1, $2) RETURNING id, user_id, event_id, created_at',
    [userId, eventId]
  );
  return result.rows[0];
}

export async function getRegistrationById(client, registrationId) {
  const result = await client.query(
    'SELECT id, user_id, event_id FROM registrations WHERE id = $1',
    [registrationId]
  );
  return result.rows[0];
}

export async function deleteRegistration(client, registrationId) {
  await client.query(
    'DELETE FROM registrations WHERE id = $1',
    [registrationId]
  );
}
