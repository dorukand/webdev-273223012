import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { findUserByEmail, findUserById, findUserByGoogleSub, linkGoogleAccount, createGoogleUser } from '../data/users.js';

export async function authenticateUser(email, password) {
  if (!email || !password) {
    throw new Error('Email and password are required');
  }

  const user = await findUserByEmail(email);
  if (!user) {
    throw new Error('Invalid email or password');
  }

  const passwordMatch = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatch) {
    throw new Error('Invalid email or password');
  }

  return {
    id: user.id,
    email: user.email,
    role: user.role
  };
}

export async function getUserById(id) {
  return await findUserById(id);
}

export async function linkGoogleAccountWithPassword(email, password, pendingLinking, csrfToken) {
  if (!pendingLinking || !pendingLinking.sub || !pendingLinking.email || !pendingLinking.userId || !pendingLinking.timestamp || !pendingLinking.csrfToken) {
    throw new Error('No pending Google identity found in session');
  }

  if (Date.now() - pendingLinking.timestamp > 5 * 60 * 1000) {
    throw new Error('Pending linking session expired');
  }

  if (!csrfToken || csrfToken !== pendingLinking.csrfToken) {
    throw new Error('Invalid CSRF token');
  }

  const user = await authenticateUser(email, password);
  if (user.id !== pendingLinking.userId || user.email.toLowerCase() !== pendingLinking.email.toLowerCase()) {
    throw new Error('Authenticated user does not match verified Google account session');
  }

  const linked = await linkGoogleAccount(user.id, pendingLinking.sub);
  if (!linked) {
    throw new Error('Failed to link Google account or account already linked');
  }
  return {
    id: linked.id,
    email: linked.email,
    role: linked.role
  };
}

export function generateState() {
  return crypto.randomBytes(32).toString('hex');
}

export function generateNonce() {
  return crypto.randomBytes(32).toString('hex');
}

export function generateCodeVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

export function generateCodeChallenge(verifier) {
  return crypto
    .createHash('sha256')
    .update(verifier)
    .digest('base64url');
}

function base64UrlDecode(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

export async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 5000, errorMessage = 'Fetch failed') {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  if (timeout.unref) timeout.unref();
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      throw new Error(errorMessage);
    }
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  if (timeout.unref) timeout.unref();
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timeout);
  }
}

let cachedCerts = null;
let certsExpiry = 0;

export function resetGoogleCertsCacheForTest() {
  if (process.env.NODE_ENV === 'test') {
    cachedCerts = null;
    certsExpiry = 0;
  }
}

async function getGoogleCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < certsExpiry) {
    return cachedCerts;
  }
  const data = await fetchJsonWithTimeout('https://www.googleapis.com/oauth2/v3/certs', {}, 5000, 'Failed to fetch Google public keys');
  cachedCerts = data.keys;
  certsExpiry = now + 3600 * 1000;
  return cachedCerts;
}

export async function verifyGoogleIdToken(idToken, expectedNonce, clientId) {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid ID token format');
  }

  const header = JSON.parse(base64UrlDecode(parts[0]));
  const payload = JSON.parse(base64UrlDecode(parts[1]));

  if (header.alg !== 'RS256') {
    throw new Error('Invalid signature algorithm');
  }

  if (typeof header.kid !== 'string' || header.kid.trim() === '') {
    throw new Error('Missing or invalid kid in token header');
  }

  if (
    typeof payload.sub !== 'string' || payload.sub.trim() === '' ||
    typeof payload.email !== 'string' || payload.email.trim() === '' ||
    !Number.isFinite(payload.exp) ||
    typeof payload.nonce !== 'string' || payload.nonce.trim() === ''
  ) {
    throw new Error('Missing or invalid required token claims');
  }

  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
    throw new Error('Invalid token issuer');
  }

  if (payload.aud !== clientId) {
    throw new Error('Invalid token audience');
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp < now - 60) {
    throw new Error('Token has expired');
  }

  if (payload.nonce !== expectedNonce) {
    throw new Error('Invalid token nonce');
  }

  if (payload.email_verified !== true) {
    throw new Error('Email is not verified by Google');
  }

  let keys = await getGoogleCerts(false);
  let keyObj = keys.find((k) => k.kid === header.kid);
  if (!keyObj) {
    keys = await getGoogleCerts(true);
    keyObj = keys.find((k) => k.kid === header.kid);
    if (!keyObj) {
      throw new Error('Public key not found for token kid');
    }
  }

  const pubKey = await crypto.subtle.importKey(
    'jwk',
    keyObj,
    { name: 'RSASSA-PKCS1-v1_5', hash: { name: 'SHA-256' } },
    false,
    ['verify']
  );

  const signature = Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const data = Buffer.from(`${parts[0]}.${parts[1]}`);

  const isValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    pubKey,
    signature,
    data
  );

  if (!isValid) {
    throw new Error('Invalid ID token signature');
  }

  return payload;
}

export async function handleGoogleOAuthLogin({
  code,
  codeVerifier,
  expectedState,
  state,
  expectedNonce,
  clientId,
  clientSecret,
  redirectUri
}) {
  if (!state || !expectedState || state !== expectedState) {
    throw new Error('Invalid OAuth state');
  }

  const tokens = await fetchJsonWithTimeout('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: codeVerifier
    })
  }, 5000, 'Failed to exchange authorization code for tokens');
  if (!tokens.id_token) {
    throw new Error('Missing ID token in Google response');
  }

  const payload = await verifyGoogleIdToken(tokens.id_token, expectedNonce, clientId);
  const sub = payload.sub;
  const email = payload.email;

  // 1. Check if user already exists by google_sub
  let user = await findUserByGoogleSub(sub);
  if (user) {
    return {
      action: 'login',
      user: {
        id: user.id,
        email: user.email,
        role: user.role
      }
    };
  }

  // 2. Check if user exists by email without google_sub
  const existingEmailUser = await findUserByEmail(email);
  if (existingEmailUser) {
    const err = new Error('An account with this email already exists. Explicit local password authentication is required to link your Google account.');
    err.code = 'PASSWORD_AUTHENTICATED_LINKING_REQUIRED';
    err.pendingLinking = {
      sub,
      email,
      userId: existingEmailUser.id,
      timestamp: Date.now(),
      csrfToken: generateState()
    };
    throw err;
  }

  // 3. New Google user - must be a student
  const newUser = await createGoogleUser(email, sub);
  if (!newUser) {
    // Handle race condition / concurrent insert (retry by google_sub only)
    const retryUser = await findUserByGoogleSub(sub);
    if (!retryUser) {
      throw new Error('Failed to create or link Google user');
    }
    return {
      action: 'login',
      user: {
        id: retryUser.id,
        email: retryUser.email,
        role: retryUser.role
      }
    };
  }

  return {
    action: 'login',
    user: {
      id: newUser.id,
      email: newUser.email,
      role: newUser.role
    }
  };
}
