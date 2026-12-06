import express from 'express';
import {
  authenticateUser,
  generateState,
  generateNonce,
  generateCodeVerifier,
  generateCodeChallenge,
  handleGoogleOAuthLogin,
  linkGoogleAccountWithPassword
} from '../services/authService.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session && req.session.userId) {
    return res.redirect('/events');
  }
  res.sendFile(path.join(__dirname, '../../public/login.html'));
});

router.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await authenticateUser(email, password);
    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ success: false, error: 'Session regeneration failed' });
      }
      req.session.userId = user.id;
      req.session.userRole = user.role;
      res.json({ success: true, user });
    });
  } catch (err) {
    res.status(401).json({ success: false, error: err.message });
  }
});

router.get('/api/auth/google', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const baseUrl = process.env.PUBLIC_BASE_URL;
  if (!clientId || !baseUrl) {
    return res.status(500).json({ error: 'Authentication configuration error' });
  }

  const state = generateState();
  const nonce = generateNonce();
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);

  req.session.oauthState = state;
  req.session.oauthNonce = nonce;
  req.session.codeVerifier = codeVerifier;
  req.session.oauthTimestamp = Date.now();

  const redirectUri = `${baseUrl}/api/auth/google/callback`;

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('nonce', nonce);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  res.redirect(authUrl.toString());
});

router.get('/api/auth/google/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;
    if (error) {
      return res.redirect(`/login?error=${encodeURIComponent('Authentication failed')}`);
    }

    const expectedState = req.session.oauthState;
    const expectedNonce = req.session.oauthNonce;
    const codeVerifier = req.session.codeVerifier;
    const oauthTimestamp = req.session.oauthTimestamp;

    // Clean up session oauth state (single-use)
    delete req.session.oauthState;
    delete req.session.oauthNonce;
    delete req.session.codeVerifier;
    delete req.session.oauthTimestamp;
    await new Promise((resolve, reject) => {
      req.session.save(err => err ? reject(err) : resolve());
    });


    if (!oauthTimestamp || Date.now() - oauthTimestamp > 5 * 60 * 1000) {
      return res.redirect(`/login?error=${encodeURIComponent('Authentication session expired')}`);
    }

    if (!state || !expectedState || state !== expectedState) {
      return res.redirect(`/login?error=${encodeURIComponent('Invalid OAuth state')}`);
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const baseUrl = process.env.PUBLIC_BASE_URL;
    if (!clientId || !clientSecret || !baseUrl) {
      return res.redirect('/login?error=' + encodeURIComponent('Authentication configuration error'));
    }
    const redirectUri = `${baseUrl}/api/auth/google/callback`;

    const result = await handleGoogleOAuthLogin({
      code,
      codeVerifier,
      expectedState,
      state,
      expectedNonce,
      clientId,
      clientSecret,
      redirectUri
    });

    if (result.action === 'login') {
      req.session.regenerate((err) => {
        if (err) {
          return res.redirect(`/login?error=${encodeURIComponent('Authentication failed')}`);
        }
        req.session.userId = result.user.id;
        req.session.userRole = result.user.role;
        res.redirect('/events');
      });
    }
  } catch (err) {
    if (err.code === 'PASSWORD_AUTHENTICATED_LINKING_REQUIRED') {
      req.session.pendingLinking = err.pendingLinking;
      return res.redirect('/login?linking=required');
    }
    console.error('Google OAuth callback failed');
    res.redirect('/login?error=' + encodeURIComponent('Authentication failed'));
  }
});


router.get('/api/auth/google/pending', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const pending = req.session.pendingLinking;
  if (!pending || Date.now() - pending.timestamp > 5 * 60 * 1000) {
    delete req.session.pendingLinking;
    return res.status(400).json({ success: false });
  }
  res.json({
    success: true,
    email: pending.email,
    csrfToken: pending.csrfToken
  });
});

router.post('/api/auth/google/link', async (req, res) => {
  try {
    const { email, password, csrfToken } = req.body;
    const pendingLinking = req.session.pendingLinking;
    delete req.session.pendingLinking; // Single-use
    await new Promise((resolve, reject) => {
      req.session.save(err => err ? reject(err) : resolve());
    });


    if (!pendingLinking) {
      return res.status(400).json({ success: false, error: 'No pending Google identity linking session found' });
    }

    const user = await linkGoogleAccountWithPassword(email, password, pendingLinking, csrfToken);
    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ success: false, error: 'Session regeneration failed' });
      }
      req.session.userId = user.id;
      req.session.userRole = user.role;
      res.json({ success: true, user });
    });
  } catch (err) {
    res.status(401).json({ success: false, error: err.message });
  }
});

router.post('/api/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, error: 'Could not log out' });
    }
    res.clearCookie('connect.sid');
    res.json({ success: true });
  });
});

export default router;
