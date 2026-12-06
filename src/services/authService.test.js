import test from 'node:test';
import assert from 'node:assert';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';

dotenv.config();

process.env.NODE_ENV = 'test';

const url = new URL(process.env.DATABASE_URL);
url.pathname = '/club_events_test';
process.env.DATABASE_URL = url.toString();

const { default: pool } = await import('../db/db.js');
const { authenticateUser, getUserById } = await import('./authService.js');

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
  const userRes = await pool.query(
    'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
    ['authstudent@uni.edu', passwordHash, 'student']
  );
  return { userId: userRes.rows[0].id };
}

test('authenticateUser throws error when email or password is missing', async () => {
  await assert.rejects(
    async () => await authenticateUser('', 'password123'),
    /Email and password are required/
  );
  await assert.rejects(
    async () => await authenticateUser('authstudent@uni.edu', ''),
    /Email and password are required/
  );
});

test('authenticateUser throws error when user does not exist', async () => {
  await resetTestDb();
  await assert.rejects(
    async () => await authenticateUser('nonexistent@uni.edu', 'password123'),
    /Invalid email or password/
  );
});

test('authenticateUser throws error when password does not match', async () => {
  await resetTestDb();
  await assert.rejects(
    async () => await authenticateUser('authstudent@uni.edu', 'wrongpassword'),
    /Invalid email or password/
  );
});

test('authenticateUser succeeds with correct credentials', async () => {
  const { userId } = await resetTestDb();
  const user = await authenticateUser('authstudent@uni.edu', 'password123');
  assert.strictEqual(user.id, userId);
  assert.strictEqual(user.email, 'authstudent@uni.edu');
  assert.strictEqual(user.role, 'student');
});

test('getUserById returns user when found and null when not found', async () => {
  const { userId } = await resetTestDb();
  const user = await getUserById(userId);
  assert.ok(user);
  assert.strictEqual(user.id, userId);

  const missingUser = await getUserById(999999);
  assert.strictEqual(missingUser, null);
});

test.after(async () => {
  await pool.end();
});
