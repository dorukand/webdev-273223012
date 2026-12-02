import pool from './db.js';
import bcrypt from 'bcrypt';

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Clear existing data (optional, or insert if not exists)
    await client.query('TRUNCATE registrations, events, users RESTART IDENTITY CASCADE;');

    // Hash passwords
    const studentPasswordHash = await bcrypt.hash('password123', 10);
    const organizerPasswordHash = await bcrypt.hash('password123', 10);

    // Insert seeded users
    const studentRes = await client.query(`
      INSERT INTO users (email, password_hash, role)
      VALUES ($1, $2, $3)
      RETURNING id;
    `, ['student@uni.edu', studentPasswordHash, 'student']);

    const organizerRes = await client.query(`
      INSERT INTO users (email, password_hash, role)
      VALUES ($1, $2, $3)
      RETURNING id;
    `, ['organizer@uni.edu', organizerPasswordHash, 'organizer']);

    const organizerId = organizerRes.rows[0].id;

    // Insert seeded upcoming events
    const futureDate1 = new Date(Date.now() + 86400000 * 3).toISOString(); // 3 days from now
    const futureDate2 = new Date(Date.now() + 86400000 * 7).toISOString(); // 7 days from now

    await client.query(`
      INSERT INTO events (title, description, date, location, capacity, organizer_id)
      VALUES 
      ($1, $2, $3, $4, $5, $6),
      ($7, $8, $9, $10, $11, $12);
    `, [
      'Coding Club Hackathon',
      'Build an app in 24 hours with fellow students.',
      futureDate1,
      'Tech Building Room 101',
      50,
      organizerId,
      'Robotics Workshop',
      'Learn the basics of assembling and programming wheeled robots.',
      futureDate2,
      'Engineering Hall Lab B',
      30,
      organizerId
    ]);

    await client.query('COMMIT');
    console.log('Seeding completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seeding failed:', err);
    throw err;
  } finally {
    client.release();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
}).finally(() => {
  pool.end();
});
