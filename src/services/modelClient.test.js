import test from 'node:test';
import assert from 'node:assert';
import { suggestEventDescription } from './eventService.js';

test('Model client returns valid generated description when fake client succeeds', async () => {
  const fakeClient = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: 'This is a wonderfully generated fake event description.' }]
        }
      }
    ]
  });

  const desc = await suggestEventDescription(
    { title: 'Tech Talk', location: 'Hall A', notes: 'AI intro' },
    fakeClient
  );

  assert.strictEqual(desc, 'This is a wonderfully generated fake event description.');
});

test('Model client falls back when response is invalid (too short)', async () => {
  const fakeClient = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: 'Hi' }]
        }
      }
    ]
  });

  const desc = await suggestEventDescription(
    { title: 'Tech Talk', location: 'Hall A', notes: 'AI intro' },
    fakeClient
  );

  assert.ok(desc.includes('Tech Talk'));
  assert.ok(desc.includes('Hall A'));
});

test('Model client falls back when response is missing candidates', async () => {
  const fakeClient = async () => ({});

  const desc = await suggestEventDescription(
    { title: 'Chess Club', location: 'Room 2', notes: 'Tournament' },
    fakeClient
  );

  assert.ok(desc.includes('Chess Club'));
});

test('Model client falls back when fake client throws an error (failure)', async () => {
  const fakeClient = async () => {
    throw new Error('API down');
  };

  const desc = await suggestEventDescription(
    { title: 'Music Jam', location: 'Studio', notes: 'Bring guitar' },
    fakeClient
  );

  assert.ok(desc.includes('Music Jam'));
});

test('Model client falls back when fake client ignores abort signal and times out', async () => {
  const fakeClient = async () => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ candidates: [{ content: { parts: [{ text: 'Too late response' }] } }] });
      }, 10000);
    });
  };

  const desc = await suggestEventDescription(
    { title: 'Test Talk', location: 'Room 1', notes: 'Ignore signal' },
    fakeClient
  );

  assert.ok(desc.includes('Test Talk'));
});

test('Model client falls back when fake client times out', async () => {
  const fakeClient = async (_, signal) => {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve({ candidates: [] }), 10000);
      if (signal) {
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(new Error('Aborted'));
        });
      }
    });
  };

  // We can temporarily test with a shorter timeout or test fallback behavior
  const desc = await suggestEventDescription(
    { title: 'Art Workshop', location: 'Studio B', notes: 'Canvas' },
    fakeClient
  );

  assert.ok(desc.includes('Art Workshop'));
});
