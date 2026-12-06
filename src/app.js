import express from 'express';
import session from 'express-session';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/authRoutes.js';
import eventRoutes from './routes/eventRoutes.js';
import pool from './db/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

if (!process.env.SESSION_SECRET) {
  console.error('Error: SESSION_SECRET environment variable is required.');
  process.exit(1);
}

app.use(express.json());
// Malformed JSON handler
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    console.error('Malformed JSON error (HTTP 400)');
    const stack = err.stack ? err.stack.split('\n').slice(1).join('\n') : '';
    if (stack) console.error(stack);
    if (req.headers.accept && req.headers.accept.includes('json') || req.is('json')) {
      return res.status(400).json({ error: 'Malformed JSON' });
    }
    return res.status(400).send('Bad Request: Malformed JSON');
  }
  next(err);
});

app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      httpOnly: true,
      sameSite: 'lax',
    },
  })
);

app.use(express.static(path.join(__dirname, '../public')));

app.use(authRoutes);
app.use(eventRoutes);

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'ok', db: 'ok' });
  } catch (err) {
    console.error('Database connection failed during health check');
    const stack = err.stack ? err.stack.split('\n').slice(1).join('\n') : '';
    if (stack) console.error(stack);
    res.status(503).json({ status: 'error', db: 'down' });
  }
});

app.get('/', (req, res) => {
  res.redirect('/events');
});

// 404 handler
app.use((req, res) => {
  if (req.headers.accept && req.headers.accept.includes('json')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.status(404).send('Not Found');
});

// Error handler (logs on server, never exposes stack traces to users)
app.use((err, req, res, next) => {
  console.error('Internal Server Error');
  const stack = err.stack ? err.stack.split('\n').slice(1).join('\n') : '';
  if (stack) console.error(stack);
  if (req.headers.accept && req.headers.accept.includes('json')) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
  res.status(500).send('Internal Server Error');
});

export default app;
