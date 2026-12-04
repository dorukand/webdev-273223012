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

export async function getUpcomingEvents(userId) {
  if (userId) {
    const result = await pool.query(
      `SELECT
        e.id,
        e.title,
        e.description,
        e.date,
        e.location,
        e.capacity,
        e.organizer_id,
        e.created_at,
        COALESCE(r_count.cnt, 0)::INTEGER AS registered_count,
        (e.capacity - COALESCE(r_count.cnt, 0))::INTEGER AS available_places,
        CASE WHEN user_reg.id IS NOT NULL THEN true ELSE false END AS is_registered,
        user_reg.id AS registration_id
      FROM events e
      LEFT JOIN (
        SELECT event_id, COUNT(*) as cnt
        FROM registrations
        GROUP BY event_id
      ) r_count ON r_count.event_id = e.id
      LEFT JOIN (
        SELECT id, event_id
        FROM registrations
        WHERE user_id = $1
      ) user_reg ON user_reg.event_id = e.id
      WHERE e.date >= NOW()
      ORDER BY e.date ASC`,
      [userId]
    );
    return result.rows;
  } else {
    const result = await pool.query(
      `SELECT
        e.id,
        e.title,
        e.description,
        e.date,
        e.location,
        e.capacity,
        e.organizer_id,
        e.created_at,
        COALESCE(r_count.cnt, 0)::INTEGER AS registered_count,
        (e.capacity - COALESCE(r_count.cnt, 0))::INTEGER AS available_places,
        false AS is_registered,
        NULL AS registration_id
      FROM events e
      LEFT JOIN (
        SELECT event_id, COUNT(*) as cnt
        FROM registrations
        GROUP BY event_id
      ) r_count ON r_count.event_id = e.id
      WHERE e.date >= NOW()
      ORDER BY e.date ASC`
    );
    return result.rows;
  }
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
export async function getMyRegistrations(client, userId) {
  const result = await client.query(
    `SELECT r.id AS registration_id,
            e.id AS event_id,
            e.title,
            e.date,
            e.location
     FROM registrations r
     JOIN events e ON e.id = r.event_id
     WHERE r.user_id = $1
     ORDER BY e.date ASC`,
    [userId]
  );

  return result.rows;
}
export async function insertEvent(client, organizerId, event) {
  const result = await client.query(
    `INSERT INTO events
      (title, description, date, location, capacity, organizer_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, title, description, date, location, capacity, organizer_id`,
    [
      event.title,
      event.description,
      event.date,
      event.location,
      event.capacity,
      organizerId
    ]
  );

  return result.rows[0];
}
