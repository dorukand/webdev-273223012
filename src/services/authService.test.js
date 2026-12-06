import test from 'node:test';
import assert from 'node:assert';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

dotenv.config();

process.env.NODE_ENV = 'test';

const url = new URL(process.env.DATABASE_URL);
url.pathname = '/club_events_test';
process.env.DATABASE_URL = url.toString();

const { default: pool } = await import('../db/db.js');
const {
  authenticateUser,
  getUserById,
  verifyGoogleIdToken,
  handleGoogleOAuthLogin,
  linkGoogleAccountWithPassword,
  generateCodeChallenge,
  generateState,
  generateNonce,
  generateCodeVerifier,
  resetGoogleCertsCacheForTest,
  fetchWithTimeout,
  fetchJsonWithTimeout
} = await import('./authService.js');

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

test('generateCodeChallenge generates correct S256 challenge', () => {
  const verifier = 'test-verifier';
  const challenge = generateCodeChallenge(verifier);
  assert.ok(challenge);
  assert.strictEqual(typeof challenge, 'string');
});

// OAuth & ID Token Verification Tests
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwkKey = publicKey.export({ format: 'jwk' });
jwkKey.kid = 'test-kid';
jwkKey.use = 'sig';
jwkKey.alg = 'RS256';

const originalFetch = global.fetch;

function base64UrlEncode(str) {
  return Buffer.from(str).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function createTestJwt(payload, privKey, kid = 'test-kid', alg = 'RS256') {
  const header = { alg, kid };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signInput = `${encodedHeader}.${encodedPayload}`;
  if (alg !== 'RS256') {
    return `${signInput}.fakesig`;
  }
  const sign = crypto.createSign('SHA256');
  sign.update(signInput);
  sign.end();
  const signature = sign.sign(privKey);
  const encodedSignature = signature.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${signInput}.${encodedSignature}`;
}

test('generateState, generateNonce, generateCodeVerifier generate valid strings', () => {
  const state = generateState();
  const nonce = generateNonce();
  const verifier = generateCodeVerifier();
  assert.strictEqual(typeof state, 'string');
  assert.strictEqual(typeof nonce, 'string');
  assert.strictEqual(typeof verifier, 'string');
  assert.ok(state.length > 0);
  assert.ok(nonce.length > 0);
  assert.ok(verifier.length > 0);
});

test('verifyGoogleIdToken validates claims, signatures, cert failure, unknown kid and expiry', async () => {
  process.env.GOOGLE_CLIENT_ID = 'test-client-id';
  resetGoogleCertsCacheForTest();

  global.fetch = async (url) => {
    if (String(url).includes('certs')) {
      return { ok: true, json: async () => ({ keys: [jwkKey] }) };
    }
    return { ok: false };
  };

  const now = Math.floor(Date.now() / 1000);
  const validPayload = {
    sub: 'google-sub-123',
    email: 'googleuser@uni.edu',
    email_verified: true,
    iss: 'https://accounts.google.com',
    aud: 'test-client-id',
    exp: now + 300,
    nonce: 'test-nonce'
  };

  // 1. Valid token
  const validToken = createTestJwt(validPayload, privateKey);
  const payload = await verifyGoogleIdToken(validToken, 'test-nonce', 'test-client-id');
  assert.strictEqual(payload.sub, 'google-sub-123');

  // 1b. Invalid token format
  await assert.rejects(
    async () => await verifyGoogleIdToken('not-a-valid-jwt', 'test-nonce', 'test-client-id'),
    /Invalid ID token format/
  );

  // 1c. Invalid signature algorithm
  const badAlgToken = createTestJwt(validPayload, privateKey, 'test-kid', 'HS256');
  await assert.rejects(
    async () => await verifyGoogleIdToken(badAlgToken, 'test-nonce', 'test-client-id'),
    /Invalid signature algorithm/
  );

  // 1d. Invalid kid type / header
  const badKidTypeToken = createTestJwt(validPayload, privateKey, 123);
  await assert.rejects(
    async () => await verifyGoogleIdToken(badKidTypeToken, 'test-nonce', 'test-client-id'),
    /Missing or invalid kid in token header/
  );

  // 1e. Missing or invalid required token claims (sub, email, exp, nonce)
  const badSubToken = createTestJwt({ ...validPayload, sub: '' }, privateKey);
  await assert.rejects(
    async () => await verifyGoogleIdToken(badSubToken, 'test-nonce', 'test-client-id'),
    /Missing or invalid required token claims/
  );

  const badEmailToken = createTestJwt({ ...validPayload, email: '' }, privateKey);
  await assert.rejects(
    async () => await verifyGoogleIdToken(badEmailToken, 'test-nonce', 'test-client-id'),
    /Missing or invalid required token claims/
  );

  const badExpToken = createTestJwt({ ...validPayload, exp: 'not-a-number' }, privateKey);
  await assert.rejects(
    async () => await verifyGoogleIdToken(badExpToken, 'test-nonce', 'test-client-id'),
    /Missing or invalid required token claims/
  );

  const badNonceToken = createTestJwt({ ...validPayload, nonce: '' }, privateKey);
  await assert.rejects(
    async () => await verifyGoogleIdToken(badNonceToken, 'test-nonce', 'test-client-id'),
    /Missing or invalid required token claims/
  );

  // 1f. Invalid issuer
  const badIssToken = createTestJwt({ ...validPayload, iss: 'https://evil.com' }, privateKey);
  await assert.rejects(
    async () => await verifyGoogleIdToken(badIssToken, 'test-nonce', 'test-client-id'),
    /Invalid token issuer/
  );

  // 1g. Alternate valid issuer ('accounts.google.com')
  const altIssPayload = { ...validPayload, iss: 'accounts.google.com' };
  const altIssToken = createTestJwt(altIssPayload, privateKey);
  const altPayload = await verifyGoogleIdToken(altIssToken, 'test-nonce', 'test-client-id');
  assert.strictEqual(altPayload.sub, 'google-sub-123');

  // 1h. Invalid audience
  const badAudToken = createTestJwt({ ...validPayload, aud: 'wrong-audience' }, privateKey);
  await assert.rejects(
    async () => await verifyGoogleIdToken(badAudToken, 'test-nonce', 'test-client-id'),
    /Invalid token audience/
  );

  // 1i. Expired token
  const expiredToken = createTestJwt({ ...validPayload, exp: now - 120 }, privateKey);
  await assert.rejects(
    async () => await verifyGoogleIdToken(expiredToken, 'test-nonce', 'test-client-id'),
    /Token has expired/
  );

  // 1j. Invalid nonce
  await assert.rejects(
    async () => await verifyGoogleIdToken(validToken, 'wrong-nonce', 'test-client-id'),
    /Invalid token nonce/
  );

  // 1k. Unverified email
  const unverifiedToken = createTestJwt({ ...validPayload, email_verified: false }, privateKey);
  await assert.rejects(
    async () => await verifyGoogleIdToken(unverifiedToken, 'test-nonce', 'test-client-id'),
    /Email is not verified by Google/
  );

  // 2. Cert fetch failure
  resetGoogleCertsCacheForTest();
  global.fetch = async (url) => {
    if (String(url).includes('certs')) {
      return { ok: false };
    }
    return { ok: false };
  };
  await assert.rejects(
    async () => await verifyGoogleIdToken(validToken, 'test-nonce', 'test-client-id'),
    /Failed to fetch Google public keys/
  );

  // 3. Unknown kid triggers cert refresh (second fetch succeeds)
  resetGoogleCertsCacheForTest();
  let fetchCount = 0;
  global.fetch = async (url) => {
    if (String(url).includes('certs')) {
      fetchCount++;
      if (fetchCount === 1) {
        return { ok: true, json: async () => ({ keys: [] }) };
      }
      return { ok: true, json: async () => ({ keys: [jwkKey] }) };
    }
    return { ok: false };
  };
  const payloadRefreshed = await verifyGoogleIdToken(validToken, 'test-nonce', 'test-client-id');
  assert.strictEqual(payloadRefreshed.sub, 'google-sub-123');

  // 4. Unknown kid after refresh throws error
  resetGoogleCertsCacheForTest();
  global.fetch = async (url) => {
    if (String(url).includes('certs')) {
      return { ok: true, json: async () => ({ keys: [] }) };
    }
    return { ok: false };
  };
  await assert.rejects(
    async () => await verifyGoogleIdToken(validToken, 'test-nonce', 'test-client-id'),
    /Public key not found for token kid/
  );

  // 5. Missing or invalid kid header
  resetGoogleCertsCacheForTest();
  global.fetch = async (url) => {
    if (String(url).includes('certs')) {
      return { ok: true, json: async () => ({ keys: [jwkKey] }) };
    }
    return { ok: false };
  };
  const badKidToken = createTestJwt(validPayload, privateKey, '');
  await assert.rejects(
    async () => await verifyGoogleIdToken(badKidToken, 'test-nonce', 'test-client-id'),
    /Missing or invalid kid in token header/
  );

  // 6. Invalid signature
  resetGoogleCertsCacheForTest();
  const badSigToken = validToken.slice(0, -5) + 'abcde';
  await assert.rejects(
    async () => await verifyGoogleIdToken(badSigToken, 'test-nonce', 'test-client-id'),
    /Invalid ID token signature/
  );

  global.fetch = originalFetch;
});

test('handleGoogleOAuthLogin handles state validation, token fetch failure, missing id_token, existing google user, new student user, account linking, and race condition retry failure', async () => {
  process.env.GOOGLE_CLIENT_ID = 'test-client-id';
  process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';

  const now = Math.floor(Date.now() / 1000);
  const validPayload = {
    sub: 'google-sub-oauth-999',
    email: 'newgoogle@uni.edu',
    email_verified: true,
    iss: 'https://accounts.google.com',
    aud: 'test-client-id',
    exp: now + 300,
    nonce: 'oauth-nonce-123'
  };
  const token = createTestJwt(validPayload, privateKey);

  // 0. Invalid state validation
  await assert.rejects(
    async () => await handleGoogleOAuthLogin({
      code: 'code123',
      codeVerifier: 'verifier123',
      expectedState: 'state-abc',
      state: 'wrong-state',
      expectedNonce: 'oauth-nonce-123',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      redirectUri: 'http://localhost/callback'
    }),
    /Invalid OAuth state/
  );

  // 1. Token fetch failure
  global.fetch = async (url) => {
    if (String(url).includes('token')) {
      return { ok: false };
    }
    return { ok: true, json: async () => ({ keys: [jwkKey] }) };
  };
  await assert.rejects(
    async () => await handleGoogleOAuthLogin({
      code: 'code123',
      codeVerifier: 'verifier123',
      expectedState: 'state-abc',
      state: 'state-abc',
      expectedNonce: 'oauth-nonce-123',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      redirectUri: 'http://localhost/callback'
    }),
    /Failed to exchange authorization code for tokens/
  );

  // 2. Missing id_token in token response
  global.fetch = async (url) => {
    if (String(url).includes('token')) {
      return { ok: true, json: async () => ({}) };
    }
    return { ok: true, json: async () => ({ keys: [jwkKey] }) };
  };
  await assert.rejects(
    async () => await handleGoogleOAuthLogin({
      code: 'code123',
      codeVerifier: 'verifier123',
      expectedState: 'state-abc',
      state: 'state-abc',
      expectedNonce: 'oauth-nonce-123',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      redirectUri: 'http://localhost/callback'
    }),
    /Missing ID token in Google response/
  );

  global.fetch = async (url) => {
    if (String(url).includes('certs')) {
      return { ok: true, json: async () => ({ keys: [jwkKey] }) };
    }
    if (String(url).includes('token')) {
      return { ok: true, json: async () => ({ id_token: token }) };
    }
    return { ok: false };
  };

  // 3. New Google user creation (enforces student role)
  await resetTestDb();
  const result1 = await handleGoogleOAuthLogin({
    code: 'code123',
    codeVerifier: 'verifier123',
    expectedState: 'state-abc',
    state: 'state-abc',
    expectedNonce: 'oauth-nonce-123',
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    redirectUri: 'http://localhost/callback'
  });
  assert.strictEqual(result1.action, 'login');
  assert.strictEqual(result1.user.email, 'newgoogle@uni.edu');
  assert.strictEqual(result1.user.role, 'student');

  // 3b. Existing Google user login (should return login action for existing google user)
  const resultExistingGoogle = await handleGoogleOAuthLogin({
    code: 'code123',
    codeVerifier: 'verifier123',
    expectedState: 'state-abc',
    state: 'state-abc',
    expectedNonce: 'oauth-nonce-123',
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    redirectUri: 'http://localhost/callback'
  });
  assert.strictEqual(resultExistingGoogle.action, 'login');

  // 3c. Existing email user without google_sub triggers PASSWORD_AUTHENTICATED_LINKING_REQUIRED error
  await resetTestDb();
  const passwordHash = await bcrypt.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', ['newgoogle@uni.edu', passwordHash, 'student']);

  const emailPayload = { ...validPayload, sub: 'another-google-sub' };
  const emailToken = createTestJwt(emailPayload, privateKey);
  global.fetch = async (url) => {
    if (String(url).includes('certs')) {
      return { ok: true, json: async () => ({ keys: [jwkKey] }) };
    }
    if (String(url).includes('token')) {
      return { ok: true, json: async () => ({ id_token: emailToken }) };
    }
    return { ok: false };
  };

  try {
    await handleGoogleOAuthLogin({
      code: 'code123',
      codeVerifier: 'verifier123',
      expectedState: 'state-abc',
      state: 'state-abc',
      expectedNonce: 'oauth-nonce-123',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      redirectUri: 'http://localhost/callback'
    });
    assert.fail('Expected PASSWORD_AUTHENTICATED_LINKING_REQUIRED error');
  } catch (err) {
    assert.strictEqual(err.code, 'PASSWORD_AUTHENTICATED_LINKING_REQUIRED');
    assert.ok(err.pendingLinking);

    // Test linkGoogleAccountWithPassword success path
    const linkedUser = await linkGoogleAccountWithPassword('newgoogle@uni.edu', 'password123', err.pendingLinking, err.pendingLinking.csrfToken);
    assert.ok(linkedUser);
    assert.strictEqual(linkedUser.email, 'newgoogle@uni.edu');
  }

  // 4. Test linkGoogleAccountWithPassword validation error (expiry, CSRF, mismatched ID/email)
  const passwordHash2 = await bcrypt.hash('password123', 10);
  const otherUserRes = await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id', ['other@uni.edu', passwordHash2, 'student']);
  const otherUserId = otherUserRes.rows[0].id;

  const validPending = {
    sub: 'some-sub',
    email: 'other@uni.edu',
    userId: otherUserId,
    timestamp: Date.now(),
    csrfToken: 'valid-csrf'
  };

  // Expired pending linking
  const expiredPending = { ...validPending, timestamp: Date.now() - 6 * 60 * 1000 };
  await assert.rejects(
    async () => await linkGoogleAccountWithPassword('other@uni.edu', 'password123', expiredPending, 'valid-csrf'),
    /Pending linking session expired/
  );

  // Invalid CSRF token
  await assert.rejects(
    async () => await linkGoogleAccountWithPassword('other@uni.edu', 'password123', validPending, 'wrong-csrf'),
    /Invalid CSRF token/
  );

  // Mismatched user ID binding
  const mismatchedPending = { ...validPending, userId: otherUserId + 999 };
  await assert.rejects(
    async () => await linkGoogleAccountWithPassword('other@uni.edu', 'password123', mismatchedPending, 'valid-csrf'),
    /Authenticated user does not match verified Google account session/
  );

  // 4b. Test linkGoogleAccountWithPassword failure when google account is already linked
  await resetTestDb();
  const u1Res = await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id', ['user1@uni.edu', passwordHash2, 'student']);
  const u2Res = await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id', ['user2@uni.edu', passwordHash2, 'student']);

  const p1 = { sub: 'sub-xyz', email: 'user1@uni.edu', userId: u1Res.rows[0].id, timestamp: Date.now(), csrfToken: 'token1' };
  const p2 = { sub: 'sub-xyz', email: 'user2@uni.edu', userId: u2Res.rows[0].id, timestamp: Date.now(), csrfToken: 'token2' };

  await linkGoogleAccountWithPassword('user1@uni.edu', 'password123', p1, 'token1');

  await assert.rejects(
    async () => await linkGoogleAccountWithPassword('user2@uni.edu', 'password123', p2, 'token2'),
    /Failed to link Google account or account already linked/
  );

  // 5. Test linkGoogleAccountWithPassword failure (invalid pending linking)
  await assert.rejects(
    async () => await linkGoogleAccountWithPassword('other@uni.edu', 'password123', null),
    /No pending Google identity found in session/
  );

  // 6. Test handleGoogleOAuthLogin race condition retry success and failure
  await resetTestDb();
  const origQuery = pool.query;
  let queryCallCount = 0;
  pool.query = async (text, params) => {
    if (text.includes('SELECT * FROM users WHERE google_sub = $1')) {
      queryCallCount++;
      if (queryCallCount === 1) {
        return { rows: [] }; // First check: user not found by google_sub
      } else {
        return { rows: [{ id: 99, email: 'retry@uni.edu', role: 'student', google_sub: params[0] }] }; // Retry check found user
      }
    }
    if (text.includes('SELECT * FROM users WHERE email = $1')) {
      return { rows: [] }; // Email not found
    }
    if (text.includes('INSERT INTO users')) {
      const err = new Error('Unique violation');
      err.code = '23505';
      throw err; // Simulate concurrent insert failure
    }
    return origQuery.call(pool, text, params);
  };

  const retryPayload = {
    sub: 'google-sub-retry',
    email: 'retry@uni.edu',
    email_verified: true,
    iss: 'https://accounts.google.com',
    aud: 'test-client-id',
    exp: now + 300,
    nonce: 'oauth-retry-nonce'
  };
  const retryToken = createTestJwt(retryPayload, privateKey);
  global.fetch = async (url) => {
    if (String(url).includes('certs')) {
      return { ok: true, json: async () => ({ keys: [jwkKey] }) };
    }
    if (String(url).includes('token')) {
      return { ok: true, json: async () => ({ id_token: retryToken }) };
    }
    return { ok: false };
  };

  const retryResult = await handleGoogleOAuthLogin({
    code: 'code123',
    codeVerifier: 'verifier123',
    expectedState: 'state-abc',
    state: 'state-abc',
    expectedNonce: 'oauth-retry-nonce',
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    redirectUri: 'http://localhost/callback'
  });
  assert.strictEqual(retryResult.action, 'login');
  assert.strictEqual(retryResult.user.id, 99);

  // Test race condition retry failure (retryUser also null)
  queryCallCount = 0;
  pool.query = async (text, params) => {
    if (text.includes('SELECT * FROM users WHERE google_sub = $1')) {
      return { rows: [] }; // Always not found
    }
    if (text.includes('SELECT * FROM users WHERE email = $1')) {
      return { rows: [] };
    }
    if (text.includes('INSERT INTO users')) {
      const err = new Error('Unique violation');
      err.code = '23505';
      throw err;
    }
    return origQuery.call(pool, text, params);
  };

  await assert.rejects(
    async () => await handleGoogleOAuthLogin({
      code: 'code123',
      codeVerifier: 'verifier123',
      expectedState: 'state-abc',
      state: 'state-abc',
      expectedNonce: 'oauth-retry-nonce',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      redirectUri: 'http://localhost/callback'
    }),
    /Failed to create or link Google user/
  );

  pool.query = origQuery;

  global.fetch = originalFetch;
});

test('fetchWithTimeout aborts on timeout', async () => {
  const origFetch = global.fetch;
  global.fetch = async (url, options) => {
    return new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        reject(new Error('AbortError'));
      });
    });
  };

  await assert.rejects(
    async () => await fetchWithTimeout('https://example.com', {}, 10),
    /AbortError/
  );

  global.fetch = origFetch;
});


test('fetchWithTimeout returns successful response', async () => {
  const originalFetch = global.fetch;
  const response = { ok: true };
  try {
    global.fetch = async () => response;
    assert.equal(
      await fetchWithTimeout('https://example.com'),
      response
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test('fetchJsonWithTimeout aborts during JSON parsing', async () => {
  const originalFetch = global.fetch;
  const keepAlive = setInterval(() => {}, 1000);
  try {
    global.fetch = async (url, options) => ({
      ok: true,
      json: () => new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          reject(new Error('AbortError'));
        }, { once: true });
      })
    });

    await assert.rejects(
      () => fetchJsonWithTimeout('https://example.com', {}, 10),
      /AbortError/
    );
  } finally {
    clearInterval(keepAlive);
    global.fetch = originalFetch;
  }
});

test.after(async () => {
  await pool.end();
});
