// A harness's page is waited for while it goes on drawing, and given up only once it stands still.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitForDrawn, waitForTrue, drawnOrReloaded } from '../lib/cdp.mjs';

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

test('a page that closed is not waited for: the first answer that says so ends the wait', async () => {
  for (const said of ['Runtime.evaluate: Session with given id not found.', 'Runtime.evaluate: the browser connection closed']) {
    const gone = () => { let n = 0; return { send: async () => { n++; throw new Error(said); }, asked: () => n }; };
    const drawn = gone(), loaded = gone(), harness = gone();
    assert.equal(await waitForDrawn(drawn.send, 's', { quiet: 5, intervalMs: 0 }), false);
    assert.equal(await waitForTrue(loaded.send, 's', 'true', { attempts: 5, intervalMs: 0, tolerateErrors: true }), false);
    assert.equal(await waitForTrue(harness.send, 's', 'window.__dseHarnessReady === true', { attempts: 5, intervalMs: 0, tolerateErrors: true }), false);
    assert.deepEqual([drawn.asked(), loaded.asked(), harness.asked()], [1, 1, 1], said);
  }
  // Any other error is a page on its way somewhere, still asked.
  let n = 0;
  const moving = async () => { if (++n < 4) throw new Error('Runtime.evaluate: Inspected target navigated or closed'); return { result: { value: true } }; };
  assert.equal(await waitForTrue(moving, 's', 'true', { attempts: 5, intervalMs: 0, tolerateErrors: true }), true);
  assert.equal(n, 4);
});

test('a page of drawn components is measured however long it goes on loading, and one that never settles is not', async () => {
  const { openLoaded } = await import('../lib/code-capture.mjs');
  const page = (drawnAt) => { let n = 0; return async (method) => (method === 'Target.createTarget' ? { targetId: 't' } : method === 'Target.attachToTarget' ? { sessionId: 's' }
    : method === 'Runtime.evaluate' ? { result: { value: ++n >= drawnAt ? true : [Math.floor(Math.min(n, 3000) / 100), 0, 0].join() } } : {}); };
  const ready = 'window.__dseHarnessReady === true';
  assert.equal((await openLoaded(page(2500), 'http://localhost/', ready, { intervalMs: 0 })).sessionId, 's', 'twice the looks a minute holds');
  assert.equal((await openLoaded(page(Infinity), 'http://localhost/', ready, { intervalMs: 0 })).sessionId, null);
});

test('a page that stands still is loaded once more, and given up only if it stands still again', async () => {
  const page = (drawsAfter) => { let loads = 0; return { loads: () => loads, send: async (method) => { if (method === 'Page.reload') { loads++; return {}; } return { result: { value: loads >= drawsAfter ? true : '12,0,3' } }; } }; };
  const late = page(1), never = page(9), first = page(0), opts = { quiet: 5, intervalMs: 0 };
  assert.deepEqual([await drawnOrReloaded(late.send, 's', opts), late.loads()], [true, 1]);
  assert.deepEqual([await drawnOrReloaded(never.send, 's', opts), never.loads()], [false, 1]);
  assert.deepEqual([await drawnOrReloaded(first.send, 's', opts), first.loads()], [true, 0]);
});
