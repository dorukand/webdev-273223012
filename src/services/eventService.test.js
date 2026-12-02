import test from 'node:test';
import assert from 'node:assert';
import dotenv from 'dotenv';

dotenv.config();

// Ensure test database is used before importing any modules that use db.js
const url = new URL(process.env.DATABASE_URL);
url.pathname = '/club_events_test';
process.env.DATABASE_URL = url.toString();

// Dynamic imports after setting DATABASE_URL
const { default: pool } = await import('../db/db.js');
const { registerForEvent, cancelRegistration } = await import('./eventService.js');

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
  
  const studentRes = await pool.query(
    'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
    ['student1@uni.edu', 'hash', 'student']
  );
  const student2Res = await pool.query(
    'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
    ['student2@uni.edu', 'hash', 'student']
  );
  const organizerRes = await pool.query(
    'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
    ['organizer@uni.edu', 'hash', 'organizer']
  );

  const eventRes = await pool.query(
    'INSERT INTO events (title, description, date, location, capacity, organizer_id) VALUES ($1, $2, NOW() + INTERVAL \'1 day\', $3, $4, $5) RETURNING id',
    ['Test Event', 'Desc', 'Location', 1, organizerRes.rows[0].id]
  );

  return {
    studentId: studentRes.rows[0].id,
    student2Id: student2Res.rows[0].id,
    organizerId: organizerRes.rows[0].id,
    eventId: eventRes.rows[0].id
  };
}

test('AC-12: A signed-in student can register for an available event', async () => {
  const { studentId, eventId } = await resetTestDb();
  const registration = await registerForEvent(studentId, eventId);
  assert.ok(registration.id);
  assert.strictEqual(registration.user_id, studentId);
  assert.strictEqual(registration.event_id, eventId);
});

test('AC-13: A student who tries to register for a full event receives EVENT_FULL error and no registration is created', async () => {
  const { studentId, student2Id, eventId } = await resetTestDb();
  // Student 1 registers (fills capacity 1)
  await registerForEvent(studentId, eventId);

  // Count registrations before failed attempt
  const countBeforeRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE event_id = $1', [eventId]);
  const countBefore = parseInt(countBeforeRes.rows[0].count, 10);

  // Student 2 tries to register (should fail)
  await assert.rejects(
    async () => {
      await registerForEvent(student2Id, eventId);
    },
    (err) => {
      assert.strictEqual(err.code, 'EVENT_FULL');
      return true;
    }
  );

  // Assert existing data unchanged (registration count remains same)
  const countAfterRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE event_id = $1', [eventId]);
  const countAfter = parseInt(countAfterRes.rows[0].count, 10);
  assert.strictEqual(countAfter, countBefore);
});

test('AC-7 / Duplicate registration: A student who registers twice for the same event receives ALREADY_REGISTERED error', async () => {
  const { studentId, eventId } = await resetTestDb();
  await registerForEvent(studentId, eventId);

  const countBeforeRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE event_id = $1', [eventId]);
  const countBefore = parseInt(countBeforeRes.rows[0].count, 10);

  await assert.rejects(
    async () => {
      await registerForEvent(studentId, eventId);
    },
    (err) => {
      assert.strictEqual(err.code, 'ALREADY_REGISTERED');
      return true;
    }
  );

  const countAfterRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE event_id = $1', [eventId]);
  const countAfter = parseInt(countAfterRes.rows[0].count, 10);
  assert.strictEqual(countAfter, countBefore);
});

test('AC-14: A student can cancel their own registration', async () => {
  const { studentId, eventId } = await resetTestDb();
  const registration = await registerForEvent(studentId, eventId);

  await cancelRegistration(studentId, registration.id);

  const countRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE id = $1', [registration.id]);
  assert.strictEqual(parseInt(countRes.rows[0].count, 10), 0);
});

test('AC-15: A student who tries to cancel another student\'s registration receives UNAUTHORIZED_CANCELLATION error', async () => {
  const { studentId, student2Id, eventId } = await resetTestDb();
  const registration = await registerForEvent(studentId, eventId);

  const countBeforeRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE id = $1', [registration.id]);
  const countBefore = parseInt(countBeforeRes.rows[0].count, 10);

  // Student 2 tries to cancel Student 1's registration
  await assert.rejects(
    async () => {
      await cancelRegistration(student2Id, registration.id);
    },
    (err) => {
      assert.strictEqual(err.code, 'UNAUTHORIZED_CANCELLATION');
      return true;
    }
  );

  // Assert registration still exists and data unchanged
  const countAfterRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE id = $1', [registration.id]);
  const countAfter = parseInt(countAfterRes.rows[0].count, 10);
  assert.strictEqual(countAfter, countBefore);
});

test.after(async () => {
  await pool.end();
});
