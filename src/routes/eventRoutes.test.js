import test from 'node:test';
import assert from 'node:assert';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';

dotenv.config();

process.env.NODE_ENV = 'test';

process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'test-session-secret';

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
    ['Test Event', 'Desc', 'Location', 10, organizer.rows[0].id]
  );

  return {
    student1Id: student1.rows[0].id,
    student2Id: student2.rows[0].id,
    organizerId: organizer.rows[0].id,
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

test('Invalid ID formats and out-of-range IDs return 400', async () => {
  await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  for (const badId of ['abc', '-1', '0', '1.5', 'NaN', '2147483648']) {
    const res = await fetch(`${baseUrl}/api/events/${badId}/registrations`, {
      method: 'POST',
      headers: { Cookie: cookie }
    });
    assert.strictEqual(res.status, 400, `Expected 400 for bad event ID: ${badId}`);

    const resDel = await fetch(`${baseUrl}/api/registrations/${badId}`, {
      method: 'DELETE',
      headers: { Cookie: cookie }
    });
    assert.strictEqual(resDel.status, 400, `Expected 400 for bad registration ID: ${badId}`);
  }
});

test('AC-2 / AC-12: Signed-in student receives successful registration response with 201', async () => {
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

test('AC-7 / Duplicate registration: Student registering twice receives 409 and leaves data unchanged', async () => {
  const { eventId } = await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie }
  });

  const countBeforeRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE event_id = $1', [eventId]);
  const countBefore = parseInt(countBeforeRes.rows[0].count, 10);

  const res = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie }
  });
  assert.strictEqual(res.status, 409);

  const countAfterRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE event_id = $1', [eventId]);
  const countAfter = parseInt(countAfterRes.rows[0].count, 10);
  assert.strictEqual(countAfter, countBefore);
});

test('AC-3 / AC-13: Student registering for full event receives 409 and leaves data unchanged', async () => {
  const { eventId } = await resetTestDb();
  await pool.query('UPDATE events SET capacity = 1 WHERE id = $1', [eventId]);

  const cookie1 = await login('student1@uni.edu', 'password123');
  const cookie2 = await login('student2@uni.edu', 'password123');

  await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie1 }
  });

  const countBeforeRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE event_id = $1', [eventId]);
  const countBefore = parseInt(countBeforeRes.rows[0].count, 10);

  const res = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie2 }
  });
  assert.strictEqual(res.status, 409);

  const countAfterRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE event_id = $1', [eventId]);
  const countAfter = parseInt(countAfterRes.rows[0].count, 10);
  assert.strictEqual(countAfter, countBefore);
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

test('AC-15: Student trying to cancel another student\'s registration receives 403 and leaves record unchanged', async () => {
  const { eventId } = await resetTestDb();
  const cookie1 = await login('student1@uni.edu', 'password123');
  const cookie2 = await login('student2@uni.edu', 'password123');

  const regRes = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie1 }
  });
  const regData = await regRes.json();
  const regId = regData.registration.id;

  const countBeforeRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE id = $1', [regId]);
  assert.strictEqual(parseInt(countBeforeRes.rows[0].count, 10), 1);

  const res = await fetch(`${baseUrl}/api/registrations/${regId}`, {
    method: 'DELETE',
    headers: { Cookie: cookie2 }
  });
  assert.strictEqual(res.status, 403);

  const countAfterRes = await pool.query('SELECT COUNT(*) FROM registrations WHERE id = $1', [regId]);
  assert.strictEqual(parseInt(countAfterRes.rows[0].count, 10), 1);
});

test('Organizer cannot register or cancel registrations (receives 403) and leaves database records unchanged', async () => {
  const { eventId } = await resetTestDb();
  const studentCookie = await login('student1@uni.edu', 'password123');
  const organizerCookie = await login('organizer@uni.edu', 'password123');

  // Student registers so there is a registration to try canceling
  const regRes = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: studentCookie }
  });
  const regData = await regRes.json();
  const regId = regData.registration.id;

  const countBeforeRegs = await pool.query('SELECT COUNT(*) FROM registrations');
  const countBefore = parseInt(countBeforeRegs.rows[0].count, 10);

  // Organizer tries to register for event -> receives 403
  const resReg = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: organizerCookie }
  });
  assert.strictEqual(resReg.status, 403);

  // Organizer tries to cancel student's registration -> receives 403
  const resCancel = await fetch(`${baseUrl}/api/registrations/${regId}`, {
    method: 'DELETE',
    headers: { Cookie: organizerCookie }
  });
  assert.strictEqual(resCancel.status, 403);

  // Verify registration count in DB is completely unchanged
  const countAfterRegs = await pool.query('SELECT COUNT(*) FROM registrations');
  const countAfter = parseInt(countAfterRegs.rows[0].count, 10);
  assert.strictEqual(countAfter, countBefore);
    const registrationStillExists = await pool.query(
    'SELECT id FROM registrations WHERE id = $1',
    [regId]
  );

  assert.strictEqual(registrationStillExists.rows.length, 1);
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

test('AC-4: API correctly tracks available places upon registration and cancellation', async () => {
  const { eventId } = await resetTestDb();
  await pool.query('UPDATE events SET capacity = 5 WHERE id = $1', [eventId]);
  const cookie = await login('student1@uni.edu', 'password123');

  const res1 = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: cookie }
  });
  const data1 = await res1.json();
  const event = data1.events.find(e => e.id === eventId);
  assert.strictEqual(event.capacity, 5);
  assert.strictEqual(event.available_places, 5);
  assert.strictEqual(event.is_registered, false);

  const regRes = await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie }
  });
  assert.strictEqual(regRes.status, 201);
  const regData = await regRes.json();
  const regId = regData.registration.id;

  const res2 = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: cookie }
  });
  const data2 = await res2.json();
  const event2 = data2.events.find(e => e.id === eventId);
  assert.strictEqual(event2.available_places, 4);
  assert.strictEqual(event2.is_registered, true);
  assert.strictEqual(event2.registration_id, regId);

  const cancelRes = await fetch(`${baseUrl}/api/registrations/${regId}`, {
    method: 'DELETE',
    headers: { Cookie: cookie }
  });
  assert.strictEqual(cancelRes.status, 204);

  const res3 = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: cookie }
  });
  const data3 = await res3.json();
  const event3 = data3.events.find(e => e.id === eventId);
  assert.strictEqual(event3.available_places, 5);
  assert.strictEqual(event3.is_registered, false);
  assert.strictEqual(event3.registration_id, null);
});

test('Registration privacy: Student 2 does not see Student 1 registration data', async () => {
  const { eventId } = await resetTestDb();
  const cookie1 = await login('student1@uni.edu', 'password123');
  const cookie2 = await login('student2@uni.edu', 'password123');

  await fetch(`${baseUrl}/api/events/${eventId}/registrations`, {
    method: 'POST',
    headers: { Cookie: cookie1 }
  });

  const res2 = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: cookie2 }
  });
  const data2 = await res2.json();
  const eventForStudent2 = data2.events.find(e => e.id === eventId);

  assert.strictEqual(eventForStudent2.is_registered, false);
  assert.strictEqual(eventForStudent2.registration_id, null);
});

test('Unauthenticated POST /api/events/suggest-description returns 401', async () => {
  await resetTestDb();
  const res = await fetch(`${baseUrl}/api/events/suggest-description`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'AI Talk', location: 'Hall A' })
  });
  assert.strictEqual(res.status, 401);
});

test('Student POST /api/events/suggest-description returns 403', async () => {
  await resetTestDb();
  const studentCookie = await login('student1@uni.edu', 'password123');
  const res = await fetch(`${baseUrl}/api/events/suggest-description`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: studentCookie
    },
    body: JSON.stringify({ title: 'AI Talk', location: 'Hall A' })
  });
  assert.strictEqual(res.status, 403);
});

test('Organizer POST /api/events/suggest-description with invalid input returns 400', async () => {
  await resetTestDb();
  const organizerCookie = await login('organizer@uni.edu', 'password123');
  const res = await fetch(`${baseUrl}/api/events/suggest-description`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: organizerCookie
    },
    body: JSON.stringify({ title: '', location: '' })
  });
  assert.strictEqual(res.status, 400);
});

test('Organizer POST /api/events/suggest-description returns suggested description using fake model client', async () => {
  await resetTestDb();
  const organizerCookie = await login('organizer@uni.edu', 'password123');

  app.locals.customModelClient = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: 'This is an AI generated description for our club event.' }]
        }
      }
    ]
  });

  try {
    const res = await fetch(`${baseUrl}/api/events/suggest-description`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: organizerCookie
      },
      body: JSON.stringify({ title: 'AI Workshop', location: 'Lab 1', notes: 'Bring laptop' })
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.description, 'This is an AI generated description for our club event.');
  } finally {
    app.locals.customModelClient = undefined;
  }
});
test('AC-1: Student sees upcoming event title, date and location', async () => {
  const { eventId } = await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  const res = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: cookie }
  });

  assert.strictEqual(res.status, 200);

  const data = await res.json();
  const event = data.events.find(e => e.id === eventId);

  assert.ok(event);
  assert.strictEqual(event.title, 'Test Event');
  assert.strictEqual(event.location, 'Location');
  assert.ok(new Date(event.date).getTime() > Date.now());
});

test('AC-8: Incorrect password is rejected', async () => {
  await resetTestDb();

  const res = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student1@uni.edu',
      password: 'wrongpassword'
    })
  });

  assert.strictEqual(res.status, 401);

  const data = await res.json();
  assert.strictEqual(data.success, false);
  assert.strictEqual(data.error, 'Invalid email or password');

  const cookie = res.headers.get('set-cookie');

  const page = await fetch(`${baseUrl}/events`, {
    redirect: 'manual',
    headers: cookie ? { Cookie: cookie } : {}
  });

  assert.strictEqual(page.status, 302);
  assert.strictEqual(page.headers.get('location'), '/login');
});

test('AC-9: Visitor opening events is redirected to login', async () => {
  const res = await fetch(`${baseUrl}/events`, {
    redirect: 'manual'
  });

  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.get('location'), '/login');
});

test('AC-10: Seeded student sees seeded upcoming events', async () => {
  const { eventId } = await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  const res = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: cookie }
  });

  assert.strictEqual(res.status, 200);

  const data = await res.json();
  assert.ok(data.events.some(e => e.id === eventId));
});

test('AC-11: Deleted event disappears from events list', async () => {
  const { eventId } = await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  const before = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: cookie }
  });

  assert.strictEqual(before.status, 200);
  const beforeData = await before.json();
  assert.ok(beforeData.events.some(e => e.id === eventId));

  await checkTestDatabase();
  await pool.query('DELETE FROM events WHERE id = $1', [eventId]);

  const after = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: cookie }
  });

  assert.strictEqual(after.status, 200);
  const afterData = await after.json();
  assert.ok(!afterData.events.some(e => e.id === eventId));
});
test('AC-5: Organizer creates an event and sees it in the events list', async () => {
  const { organizerId } = await resetTestDb();
  const cookie = await login('organizer@uni.edu', 'password123');

  const res = await fetch(`${baseUrl}/api/events`, {
    method: 'POST',
    headers: {
      Cookie: cookie,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      title: 'AI Workshop',
      description: 'Introduction to AI',
      location: 'Computer Lab',
      date: new Date(Date.now() + 86400000).toISOString(),
      capacity: 20
    })
  });

  assert.strictEqual(res.status, 201);

  const data = await res.json();
  assert.strictEqual(data.success, true);
  assert.strictEqual(data.event.title, 'AI Workshop');
  assert.strictEqual(data.event.organizer_id, organizerId);

  const listRes = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: cookie }
  });

  assert.strictEqual(listRes.status, 200);

  const listData = await listRes.json();
  assert.ok(listData.events.some(e => e.id === data.event.id));
});

test('AC-6: Student cannot create an event and receives 403', async () => {
  await resetTestDb();
  const cookie = await login('student1@uni.edu', 'password123');

  const before = await pool.query('SELECT COUNT(*) FROM events');

  const res = await fetch(`${baseUrl}/api/events`, {
    method: 'POST',
    headers: {
      Cookie: cookie,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      title: 'Unauthorized Event',
      description: 'Test description',
      location: 'Campus',
      date: new Date(Date.now() + 86400000).toISOString(),
      capacity: 20
    })
  });

  assert.strictEqual(res.status, 403);

  const after = await pool.query('SELECT COUNT(*) FROM events');
  assert.strictEqual(after.rows[0].count, before.rows[0].count);
});
test('OAuth initiation uses state, nonce and PKCE', async () => {
  const oldId = process.env.GOOGLE_CLIENT_ID;
  const oldUrl = process.env.PUBLIC_BASE_URL;

  try {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id';
    process.env.PUBLIC_BASE_URL = baseUrl;

    const res = await fetch(`${baseUrl}/api/auth/google`, {
      redirect: 'manual'
    });

    assert.equal(res.status, 302);

    const target = new URL(res.headers.get('location'));

    assert.equal(target.origin, 'https://accounts.google.com');
    assert.equal(target.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(target.searchParams.get('state'));
    assert.ok(target.searchParams.get('nonce'));
    assert.ok(target.searchParams.get('code_challenge'));
    assert.equal(target.searchParams.get('redirect_uri'),
      `${baseUrl}/api/auth/google/callback`);
    assert.ok(res.headers.get('set-cookie'));
  } finally {
    if (oldId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = oldId;
    if (oldUrl === undefined) delete process.env.PUBLIC_BASE_URL;
    else process.env.PUBLIC_BASE_URL = oldUrl;
  }
});

test('OAuth callback rejects missing session', async () => {
  const res = await fetch(
    `${baseUrl}/api/auth/google/callback?code=fake&state=fake`,
    { redirect: 'manual' }
  );
  assert.equal(res.status, 302);
  assert.match(res.headers.get('location'), /^\/login\?error=/);
});

test('OAuth pending identity requires a valid session', async () => {
  const res = await fetch(`${baseUrl}/api/auth/google/pending`);
  assert.equal(res.status, 400);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal((await res.json()).success, false);
});

test('OAuth linking rejects requests without pending identity', async () => {
  const res = await fetch(`${baseUrl}/api/auth/google/link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student1@uni.edu',
      password: 'password123',
      csrfToken: 'invalid'
    })
  });

  assert.equal(res.status, 400);
  assert.equal((await res.json()).success, false);
});
