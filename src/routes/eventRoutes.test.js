import test from 'node:test';
import assert from 'node:assert';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';

dotenv.config();

// Ensure test database is used
const url = new URL(process.env.DATABASE_URL);
url.pathname = '/club_events_test';
process.env.DATABASE_URL = url.toString();

const { default: pool } = await import('../db/db.js');
const { default: app } = await import('../app.js');

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const address = server.address();
      baseUrl = `http://localhost:${address.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

async function checkTestDatabase() {
  const dbRes = await pool.query('SELECT current_database()');
  const dbName = dbRes.rows[0].current_database;
  if (dbName !== 'club_events_test') {
    throw new Error(`SAFETY ERROR: Expected database 'club_events_test', but connected to '${dbName}'! Aborting.`);
  }
}

async function resetTestDb() {
  await checkTestDatabase();
  await pool.query('TRUNCATE registrations, events, users RESTART IDENTITY CASCADE;');

  const passwordHash = await bcrypt.hash('password123', 10);

  const student1 = await pool.query(
    'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
    ['student1@uni.edu', passwordHash, 'student']
  );
  const student2 = await pool.query(
    'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
    ['student2@uni.edu', passwordHash, 'student']
  );
  const organizer = await pool.query(
    'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
    ['organizer@uni.edu', passwordHash, 'organizer']
  );

  const event = await pool.query(
    'INSERT INTO events (title, description, date, location, capacity, organizer_id) VALUES ($1, $2, NOW() + INTERVAL \'1 day\', $3, $4, $5) RETURNING id',
    ['Test Event', 'Desc', 'Location', 1, organizer.rows[0].id]
  );

  return {
    student1Id: student1.rows[0].id,
    student2Id: student2.rows[0].id,
    eventId: event.rows[0].id
  };
}

async function login(email, password) {
  const res = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  assert.strictEqual(res.status, 200);
  const cookie = res.headers.get('set-cookie');
  assert.ok(cookie, 'Session cookie should be present after login');
  return cookie;
}

test('AC-16: Unauthenticated POST /api/events/:id/registrations returns 401', async () => {
  const { eventId } = await resetTestDb();
  const res = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST'
  });
  assert.strictEqual(res.status, 401);
});

test('AC-16: Unauthenticated DELETE /api/registrations/:id returns 401', async () => {
  await resetTestDb();
  const res = await fetch(`${baseUrl}/api/registrations/1`, {
    method: 'DELETE'
  });
  assert.strictEqual(res.status, 401);
});

test('Invalid ID format returns 400', async () => {
  await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');
  const res = await fetch(`${baseUrl}/api/events/abc/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie }
  });
  assert.strictEqual(res.status, 400);
});

test('AC-12: Signed-in student registers successfully and receives 201', async () => {
  const { eventId } = await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  const res = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie }
  });
  assert.strictEqual(res.status, 201);
  const data = await res.json();
  assert.strictEqual(data.success, true);
  assert.ok(data.registration.id);
});

test('AC-7 / Duplicate registration: Student registering twice receives 409', async () => {
  const { eventId } = await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  // First registration
  await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie }
  });

  // Second registration
  const res = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie }
  });
  assert.strictEqual(res.status, 409);
});

test('AC-13: Student registering for full event receives 409', async () => {
  const { eventId } = await resetTestDb();
  const cookie1 = await login('student1@uni.edu', 'password123');
  const cookie2 = await login('student2@uni.edu', 'password123');

  // Student 1 fills capacity (1)
  await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie1 }
  });

  // Student 2 tries to register
  const res = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie2 }
  });
  assert.strictEqual(res.status, 409);
});

test('AC-14: Student cancels own registration and receives 204', async () => {
  const { eventId } = await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  const regRes = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie }
  });
  const regData = await regRes.json();
  const regId = regData.registration.id;

  const res = await fetch(`${baseUrl}/api/registrations/${regId}`, {
    method: 'DELETE',
    headers: { Cookie: cookie }
  });
  assert.strictEqual(res.status, 204);
});

test('AC-15: Student trying to cancel another student\'s registration receives 403', async () => {
  const { eventId } = await resetTestDb();
  const cookie1 = await login('student1@uni.edu', 'password123');
  const cookie2 = await login('student2@uni.edu', 'password123');

  const regRes = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie1 }
  });
  const regData = await regRes.json();
  const regId = regData.registration.id;

  // Student 2 tries to cancel Student 1's registration
  const res = await fetch(`${baseUrl}/api/registrations/${regId}`, {
    method: 'DELETE',
    headers: { Cookie: cookie2 }
  });
  assert.strictEqual(res.status, 403);
});

test('Non-existent event registration returns 404', async () => {
  await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  const res = await fetch(`${baseUrl}/api/events/99999/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie }
  });
  assert.strictEqual(res.status, 404);
});

test('Non-existent registration cancellation returns 404', async () => {
  await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  const res = await fetch(`${baseUrl}/api/registrations/99999`, {
    method: 'DELETE',
    headers: { Cookie: cookie }
  });
  assert.strictEqual(res.status, 404);
});
