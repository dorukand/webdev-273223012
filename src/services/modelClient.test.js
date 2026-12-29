import test from 'node:test';
import assert from 'node:assert';
import { suggestEventDescription as suggestForRole } from './eventService.js';

const suggestEventDescription = (inputData, customClient) =>
  suggestForRole(inputData, customClient, 'organizer');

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

test('Model client falls back when response is not a string (e.g. number)', async () => {
  const fakeClient = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: 12345 }]
        }
      }
    ]
  });

  const desc = await suggestEventDescription(
    { title: 'Number Resp', location: 'Lab 1' },
    fakeClient
  );

  assert.ok(desc.includes('Number Resp'));
});

test('Model client falls back when response is too long (> 2000 chars)', async () => {
  const fakeClient = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: 'A'.repeat(2001) }]
        }
      }
    ]
  });

  const desc = await suggestEventDescription(
    { title: 'Long Event', location: 'Hall B' },
    fakeClient
  );

  assert.ok(desc.includes('Long Event'));
});

test('Model client falls back when response is missing candidates or parts', async () => {
  const fakeClient1 = async () => ({});
  const fakeClient2 = async () => ({ candidates: [] });
  const fakeClient3 = async () => ({ candidates: [{}] });
  const fakeClient4 = async () => ({ candidates: [{ content: {} }] });
  const fakeClient5 = async () => ({ candidates: [{ content: { parts: [] } }] });

  for (const fc of [fakeClient1, fakeClient2, fakeClient3, fakeClient4, fakeClient5]) {
    const desc = await suggestEventDescription(
      { title: 'Club Meetup', location: 'Room 3', notes: 'Snacks' },
      fc
    );
    assert.ok(desc.includes('Club Meetup'));
  }
});

test('Model client handles missing inputData fields (title, location, notes variations)', async () => {
  const fakeClient = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: 'Valid description generated for partial input.' }]
        }
      }
    ]
  });

  const d1 = await suggestEventDescription({ notes: 'Only notes' }, fakeClient);
  assert.strictEqual(d1, 'Valid description generated for partial input.');

  const d2 = await suggestEventDescription({ title: 'Only title' }, fakeClient);
  assert.strictEqual(d2, 'Valid description generated for partial input.');

  const d3 = await suggestEventDescription({ location: 'Only location' }, fakeClient);
  assert.strictEqual(d3, 'Valid description generated for partial input.');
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

  const desc = await suggestEventDescription(
    { title: 'Art Workshop', location: 'Studio B', notes: 'Canvas' },
    fakeClient
  );

  assert.ok(desc.includes('Art Workshop'));
});

test('Model client falls back when GEMINI_API_KEY is missing and customClient is null', async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const desc = await suggestEventDescription({});
    assert.ok(desc.includes('our club event'));
  } finally {
    if (oldKey !== undefined) {
      process.env.GEMINI_API_KEY = oldKey;
    }
  }
});

test('Model client uses default fetch client with default model name (MODEL_NAME unset) and customClient is null', async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  const oldModel = process.env.MODEL_NAME;
  process.env.GEMINI_API_KEY = 'test-api-key';
  delete process.env.MODEL_NAME;
  const originalFetch = global.fetch;

  try {
    global.fetch = async (url) => {
      assert.ok(url.includes('gemini-3.5-flash-lite'));
      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: 'Default model description generated successfully.' }]
              }
            }
          ]
        })
      };
    };

    const desc = await suggestEventDescription({ title: 'Default Model Test', location: 'Hall C' });
    assert.strictEqual(desc, 'Default model description generated successfully.');
  } finally {
    global.fetch = originalFetch;
    if (oldKey !== undefined) {
      process.env.GEMINI_API_KEY = oldKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    if (oldModel !== undefined) {
      process.env.MODEL_NAME = oldModel;
    }
  }
});

test('Model client default fetch client throws error when res.ok is false', async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  const originalFetch = global.fetch;

  try {
    global.fetch = async () => ({
      ok: false,
      status: 400,
      json: async () => ({})
    });

    const desc = await suggestEventDescription({ title: 'Bad Request Test', location: 'Room X' });
    assert.ok(desc.includes('Bad Request Test'));
  } finally {
    global.fetch = originalFetch;
    if (oldKey !== undefined) {
      process.env.GEMINI_API_KEY = oldKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  }
});

// ---- 4 Targeted Tests Required by User ----

test('Targeted Test 1: Null or undefined inputData', async () => {
  const fakeClient = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: 'Valid description for null input.' }]
        }
      }
    ]
  });

  const dNull = await suggestEventDescription(null, fakeClient);
  assert.strictEqual(dNull, 'Valid description for null input.');

  const dUndefined = await suggestEventDescription(undefined, fakeClient);
  assert.strictEqual(dUndefined, 'Valid description for null input.');
});

test('Targeted Test 2: Explicit MODEL_NAME with mocked fetch', async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  const oldModel = process.env.MODEL_NAME;
  process.env.GEMINI_API_KEY = 'test-api-key';
  process.env.MODEL_NAME = 'gemini-pro-custom';
  const originalFetch = global.fetch;

  try {
    global.fetch = async (url) => {
      assert.ok(url.includes('gemini-pro-custom'));
      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: 'Custom explicit model response.' }]
              }
            }
          ]
        })
      };
    };

    const desc = await suggestEventDescription({ title: 'Explicit Model', location: 'Hall D' });
    assert.strictEqual(desc, 'Custom explicit model response.');
  } finally {
    global.fetch = originalFetch;
    if (oldKey !== undefined) process.env.GEMINI_API_KEY = oldKey;
    else delete process.env.GEMINI_API_KEY;
    if (oldModel !== undefined) process.env.MODEL_NAME = oldModel;
    else delete process.env.MODEL_NAME;
  }
});

test('Targeted Test 3: Null model response', async () => {
  const fakeClientNull = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: null }]
        }
      }
    ]
  });

  const descNull = await suggestEventDescription({ title: 'Null Part', location: 'Room 5' }, fakeClientNull);
  assert.ok(descNull.includes('Null Part'));

  const fakeClientNullCandidates = async () => ({
    candidates: null
  });

  const descNullCand = await suggestEventDescription({ title: 'Null Candidates', location: 'Room 6' }, fakeClientNullCandidates);
  assert.ok(descNullCand.includes('Null Candidates'));
});

test('Targeted Test 4: API key present with a custom client', async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'present-key';
  const fakeClient = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: 'Custom client with key response.' }]
        }
      }
    ]
  });

  try {
    const desc = await suggestEventDescription({ title: 'Key & Custom', location: 'Auditorium E' }, fakeClient);
    assert.strictEqual(desc, 'Custom client with key response.');
  } finally {
    if (oldKey !== undefined) process.env.GEMINI_API_KEY = oldKey;
    else delete process.env.GEMINI_API_KEY;
  }
});

test('Model client handles timer without unref method', async () => {
  const originalSetTimeout = global.setTimeout;
  const fakeClient = async () => ({
    candidates: [
      {
        content: {
          parts: [{ text: 'Fast response without unref.' }]
        }
      }
    ]
  });
  try {
    global.setTimeout = (cb, ms) => {
      const t = originalSetTimeout(cb, ms);
      delete t.unref;
      return t;
    };
    const desc = await suggestEventDescription({ title: 'No Unref', location: 'Hall F' }, fakeClient);
    assert.strictEqual(desc, 'Fast response without unref.');
  } finally {
    global.setTimeout = originalSetTimeout;
  }
});
