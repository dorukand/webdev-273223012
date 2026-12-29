import express from 'express';
import { listUpcomingEvents, registerForEvent, cancelRegistration, suggestEventDescription, createEvent, validateSuggestionInput } from '../services/eventService.js';
import path from 'path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    if (req.path.startsWith('/api/') || (req.headers.accept && req.headers.accept.includes('json'))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    return res.redirect('/login');
  }
  next();
}

function isValidId(id) {
  if (typeof id !== 'string' && typeof id !== 'number') return false;
  const str = String(id);
  if (!/^\d+$/.test(str)) return false;
  const num = Number.parseInt(str, 10);
  return Number.isSafeInteger(num) && num > 0 && num <= 2147483647;
}




router.get('/events', requireAuth, (req, res) => {
  const html = readFileSync(path.join(__dirname, '../views/events.html'), 'utf8');
  const panelStyle = req.session.userRole === 'organizer' ? 'block' : 'none';
  res.set('Cache-Control', 'no-store');
  res.send(html.replace(
    'id="organizer-panel" style="display: none;"',
    `id="organizer-panel" style="display: ${panelStyle};"`
  ));
});

router.get('/api/events', requireAuth, async (req, res) => {
  try {
    const events = await listUpcomingEvents(req.session.userId);
    res.json({ success: true, events, user: { role: req.session.userRole } });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Internal Server Error' });
  }
});

router.post('/api/events/:id/registrations', requireAuth, async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ success: false, error: 'Invalid event ID' });
  }
  try {
    const registration = await registerForEvent(req.session.userId, req.params.id);
    res.status(201).json({ success: true, registration });
  } catch (err) {
    if (err.code === 'EVENT_NOT_FOUND' || err.code === 'USER_NOT_FOUND') {
      return res.status(404).json({ success: false, error: err.message });
    }
    if (err.code === 'EVENT_FULL' || err.code === 'ALREADY_REGISTERED') {
      return res.status(409).json({ success: false, error: err.message });
    }
    if (err.code === 'FORBIDDEN_ROLE') {
      return res.status(403).json({ success: false, error: err.message });
    }
    res.status(500).json({ success: false, error: 'Internal Server Error' });
  }
});

router.delete('/api/registrations/:id', requireAuth, async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ success: false, error: 'Invalid registration ID' });
  }
  try {
    await cancelRegistration(req.session.userId, req.params.id);
    res.status(204).send();
  } catch (err) {
    if (err.code === 'REGISTRATION_NOT_FOUND' || err.code === 'USER_NOT_FOUND') {
      return res.status(404).json({ success: false, error: err.message });
    }
    if (err.code === 'UNAUTHORIZED_CANCELLATION' || err.code === 'FORBIDDEN_ROLE') {
      return res.status(403).json({ success: false, error: err.message });
    }
    res.status(500).json({ success: false, error: 'Internal Server Error' });
  }
});

router.post('/api/events/suggest-description', requireAuth, async (req, res) => {
  try {
    const { title, location, notes } = req.body || {};
    const userRole = req.session.userRole;

    validateSuggestionInput({ title, location, notes }, userRole);

    const customClient = req.app.locals.customModelClient;
    const description = await suggestEventDescription(
      { title, location, notes },
      customClient,
      userRole
    );

    res.json({ success: true, description });
  } catch (err) {
    if (err.code === 'FORBIDDEN_ROLE') {
      return res.status(403).json({ success: false, error: err.message });
    }

    if (err.code === 'INVALID_INPUT') {
      return res.status(400).json({ success: false, error: err.message });
    }

    res.status(500).json({ success: false, error: 'Failed to generate description' });
  }
});
router.post('/api/events', requireAuth, async (req, res) => {
  try {
    const event = await createEvent(
      req.session.userId,
      req.body || {}
    );

    res.status(201).json({ success: true, event });
  } catch (err) {
    if (err.code === 'FORBIDDEN_ROLE') {
      return res.status(403).json({
        success: false,
        error: err.message
      });
    }

    if (err.code === 'INVALID_EVENT') {
      return res.status(400).json({
        success: false,
        error: err.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Internal Server Error'
    });
  }
});
export default router;
