import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

if (!process.env.DATABASE_URL) {
  console.error('Error: DATABASE_URL environment variable is required.');
  process.exit(1);
}

if (process.env.NODE_ENV === 'test') {
  try {
    const parsedUrl = new URL(process.env.DATABASE_URL);
    const hostname = parsedUrl.hostname;
    if (!['localhost', '127.0.0.1', '::1'].includes(hostname)) {
      console.error('SAFETY ERROR: Database tests cannot connect to non-local host');
      process.exit(1);
    }
  } catch (err) {
    console.error('Error validating database configuration');
    process.exit(1);
  }
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

export default pool;
