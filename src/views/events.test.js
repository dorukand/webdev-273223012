import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('R2: AI suggestion form discloses third-party data sharing', () => {
  const html = readFileSync(
    new URL('./events.html', import.meta.url),
    'utf8'
  );

  assert.ok(html.includes('Event title, location and notes may be sent to Google Gemini'));
});