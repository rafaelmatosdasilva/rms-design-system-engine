// A harness's page is waited for while it goes on drawing, and given up only once it stands still.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitForDrawn } from '../lib/cdp.mjs';

const page = (says) => { let i = 0; const send = async () => ({ result: { value: says(i++) } }); return { send, asked: () => i }; };

test('a page that goes on drawing is waited for past the quiet it is allowed', async () => {
  const p = page((i) => (i === 40 ? true : `${i},0,0`));
  assert.equal(await waitForDrawn(p.send, 's', { quiet: 5, intervalMs: 0 }), true);
  assert.equal(p.asked(), 41);
});

test('a page that stands still, or never answers, is given up once the quiet is over', async () => {
  const still = page(() => '12,0,3'), silent = page(() => undefined);
  assert.equal(await waitForDrawn(still.send, 's', { quiet: 5, intervalMs: 0 }), false);
  assert.equal(still.asked(), 6);
  assert.equal(await waitForDrawn(silent.send, 's', { quiet: 5, intervalMs: 0 }), false);
  assert.equal(silent.asked(), 5);
});

test('a page that would move for ever is ended by its ceiling', async () => {
  const p = page((i) => `${i},0,0`);
  assert.equal(await waitForDrawn(p.send, 's', { quiet: 5, ceiling: 30, intervalMs: 0 }), false);
  assert.equal(p.asked(), 30);
});
