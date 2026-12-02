import express from 'express';
import { listUpcomingEvents } from '../services/eventService.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    if (req.headers.accept && req.headers.accept.includes('json')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    return res.redirect('/login');
  }
  next();
}

router.get('/events', requireAuth, (req, res) => {
  res.sendFile(path.join(__dirname, '../views/events.html'));
});

router.get('/api/events', requireAuth, async (req, res) => {
  try {
    const events = await listUpcomingEvents();
    res.json({ success: true, events });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
