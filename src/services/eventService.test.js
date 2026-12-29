import test from 'node:test';
import assert from 'node:assert';
import dotenv from 'dotenv';

dotenv.config();

process.env.NODE_ENV = 'test';

// Ensure test database is used before importing any modules that use db.js
const url = new URL(process.env.DATABASE_URL);
url.pathname = '/club_events_test';
process.env.DATABASE_URL = url.toString();

// Dynamic imports after setting DATABASE_URL
const { default: pool } = await import('../db/db.js');
const {
  registerForEvent,
  cancelRegistration,
  listUpcomingEvents,
  listMyRegistrations,
  createEvent
} = await import('./eventService.js');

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
    ['Test Event', 'Desc', 'Location', 10, organizerRes.rows[0].id]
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
  // Update event capacity to 1 for full test
  await pool.query('UPDATE events SET capacity = 1 WHERE id = $1', [eventId]);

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

test('listUpcomingEvents returns upcoming events', async () => {
  const { studentId } = await resetTestDb();
  const events = await listUpcomingEvents(studentId);
  assert.ok(Array.isArray(events));
  assert.strictEqual(events.length, 1);
});

test('registerForEvent handles user not found, forbidden role, and event not found', async () => {
  const { studentId, organizerId, eventId } = await resetTestDb();

  // User not found
  await assert.rejects(
    async () => await registerForEvent(999999, eventId),
    (err) => {
      assert.strictEqual(err.code, 'USER_NOT_FOUND');
      return true;
    }
  );

  // Forbidden role (organizer trying to register)
  await assert.rejects(
    async () => await registerForEvent(organizerId, eventId),
    (err) => {
      assert.strictEqual(err.code, 'FORBIDDEN_ROLE');
      return true;
    }
  );

  // Event not found
  await assert.rejects(
    async () => await registerForEvent(studentId, 999999),
    (err) => {
      assert.strictEqual(err.code, 'EVENT_NOT_FOUND');
      return true;
    }
  );
});

test('cancelRegistration handles user not found, forbidden role, and registration not found', async () => {
  const { studentId, organizerId, eventId } = await resetTestDb();
  const reg = await registerForEvent(studentId, eventId);

  // User not found
  await assert.rejects(
    async () => await cancelRegistration(999999, reg.id),
    (err) => {
      assert.strictEqual(err.code, 'USER_NOT_FOUND');
      return true;
    }
  );

  // Forbidden role
  await assert.rejects(
    async () => await cancelRegistration(organizerId, reg.id),
    (err) => {
      assert.strictEqual(err.code, 'FORBIDDEN_ROLE');
      return true;
    }
  );

  // Registration not found
  await assert.rejects(
    async () => await cancelRegistration(studentId, 999999),
    (err) => {
      assert.strictEqual(err.code, 'REGISTRATION_NOT_FOUND');
      return true;
    }
  );
});

test('listMyRegistrations handles user not found, forbidden role, and success', async () => {
  const { studentId, organizerId, eventId } = await resetTestDb();
  await registerForEvent(studentId, eventId);

  // User not found
  await assert.rejects(
    async () => await listMyRegistrations(999999),
    (err) => {
      assert.strictEqual(err.code, 'USER_NOT_FOUND');
      return true;
    }
  );

  // Forbidden role
  await assert.rejects(
    async () => await listMyRegistrations(organizerId),
    (err) => {
      assert.strictEqual(err.code, 'FORBIDDEN_ROLE');
      return true;
    }
  );

  // Success
  const regs = await listMyRegistrations(studentId);
  assert.ok(Array.isArray(regs));
  assert.strictEqual(regs.length, 1);
});

test('createEvent handles forbidden role and invalid event details validation', async () => {
  const { studentId, organizerId } = await resetTestDb();

  // Forbidden role (student trying to create event)
  await assert.rejects(
    async () => await createEvent(studentId, {
      title: 'Workshop',
      location: 'Room 1',
      description: 'Desc',
      date: new Date(Date.now() + 86400000).toISOString(),
      capacity: 50
    }),
    (err) => {
      assert.strictEqual(err.code, 'FORBIDDEN_ROLE');
      return true;
    }
  );

  const futureDate = new Date(Date.now() + 86400000).toISOString();
  const pastDate = new Date(Date.now() - 86400000).toISOString();

  const invalidInputs = [
    { title: '', location: 'Loc', description: 'Desc', date: futureDate, capacity: 10 },
    { title: 'A'.repeat(151), location: 'Loc', description: 'Desc', date: futureDate, capacity: 10 },
    { title: 123, location: 'Loc', description: 'Desc', date: futureDate, capacity: 10 },
    { title: 'Title', location: '', description: 'Desc', date: futureDate, capacity: 10 },
    { title: 'Title', location: 'A'.repeat(151), description: 'Desc', date: futureDate, capacity: 10 },
    { title: 'Title', location: 123, description: 'Desc', date: futureDate, capacity: 10 },
    { title: 'Title', location: 'Loc', description: 'A'.repeat(2001), date: futureDate, capacity: 10 },
    { title: 'Title', location: 'Loc', description: 123, date: futureDate, capacity: 10 },
    { title: 'Title', location: 'Loc', description: 'Desc', date: 'invalid-date', capacity: 10 },
    { title: 'Title', location: 'Loc', description: 'Desc', date: pastDate, capacity: 10 },
    { title: 'Title', location: 'Loc', description: 'Desc', date: futureDate, capacity: 'not-a-number' },
    { title: 'Title', location: 'Loc', description: 'Desc', date: futureDate, capacity: 0 },
    { title: 'Title', location: 'Loc', description: 'Desc', date: futureDate, capacity: 3000000000 }
  ];

  for (const invalid of invalidInputs) {
    await assert.rejects(
      async () => await createEvent(organizerId, invalid),
      (err) => {
        assert.strictEqual(err.code, 'INVALID_EVENT');
        return true;
      }
    );
  }

  // Success case
  const newEv = await createEvent(organizerId, {
    title: 'Valid Event',
    location: 'Auditorium',
    description: 'Valid Desc',
    date: futureDate,
    capacity: 25
  });
  assert.ok(newEv.id);
  assert.strictEqual(newEv.title, 'Valid Event');
});

test.after(async () => {
  await pool.end();
});

test('R1: Student cannot request an AI event description through the service', async () => {
  const service = await import('./eventService.js');

  let modelCalled = false;

  const fakeClient = async () => {
    modelCalled = true;
    return {
      candidates: [{
        content: {
          parts: [{ text: 'Fake event description for testing.' }]
        }
      }]
    };
  };

  await assert.rejects(
    async () => service.suggestEventDescription(
      { title: 'Workshop', location: 'Room 1' },
      fakeClient,
      'student'
    ),
    { code: 'FORBIDDEN_ROLE' }
  );

  assert.strictEqual(modelCalled, false);
});

test('Suggestion validation rejects missing input', async () => {
  const { validateSuggestionInput } = await import('./eventService.js');

  assert.throws(
    () => validateSuggestionInput(undefined, 'organizer'),
    { code: 'INVALID_INPUT' }
  );
});