// A Firefox tab whose browsing context is lost mid-check (bidi.mjs): a move between processes is waited out on the same
// tab, and only a tab Firefox no longer lists is opened again. A busy machine that answers nothing in time is met the
// same way, since the tab it was asked about is almost always still there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bidiPage } from '../lib/bidi.mjs';

const LOST = 'no such frame: DiscardedBrowsingContextError: BrowsingContext does no longer exist';
// Word for word what a command that ran out of its wait says (bidi.mjs), so these cases break when that wording moves.
const UNANSWERED = (method) => `${method}: no answer within 30s`;
const fast = { wait: { waitMs: 2000, everyMs: 1 } };

// A Firefox whose tabs move process now and then, as GitHub's runners showed: `moves` steps meet a lost context while
// the tab is still listed; `closes` steps meet one where the tab is gone for good; `loading` readiness questions are
// answered "loading" first, and `lostReady` of them meet the move. A machine too busy to answer at all is `silent`
// steps and `silentNav` navigations, each left to run out as a real one does.
function fakeFirefox({ moves = 0, closes = 0, loading = 0, lostReady = 0, never = false, silent = 0, silentNav = 0 } = {}) {
  const calls = [], gone = new Set();
  let n = 0;
  const send = async (method, params = {}) => {
    calls.push([method, params]);
    if (method === 'browsingContext.create') return { context: `tab${++n}` };
    if (method === 'browsingContext.navigate' && silentNav-- > 0) throw new Error(UNANSWERED('browsingContext.navigate'));
    if (method === 'browsingContext.getTree') { if (gone.has(params.root)) throw new Error(LOST); return { contexts: [{ context: params.root }] }; }
    if (method === 'browsingContext.close') { gone.add(params.context); return {}; }
    if (method === 'script.evaluate') {
      if (params.expression === 'document.readyState') {
        if (gone.has(params.target.context)) throw new Error(LOST);
        if (lostReady-- > 0) throw new Error(LOST);
        if (never || loading-- > 0) return { type: 'success', result: { type: 'string', value: 'loading' } };
        return { type: 'success', result: { type: 'string', value: 'complete' } };
      }
      if (silent-- > 0) throw new Error(UNANSWERED('script.evaluate'));
      if (moves-- > 0) throw new Error(LOST);
      if (closes-- > 0) { gone.add(params.target.context); throw new Error(LOST); }
      return { type: 'success', result: { type: 'string', value: `on ${params.target.context}` } };
    }
    return {};
  };
  return { send, calls };
}
const count = (calls, m) => calls.filter(([x]) => x === m).length;

test('a page is waited for by asking it, never by the navigation\'s own wait, which a move can leave unanswered', async () => {
  const ff = fakeFirefox({ loading: 3, lostReady: 2 });
  const page = await bidiPage(ff.send, 'file:///page.html', fast);
  assert.deepEqual(ff.calls.find(([m]) => m === 'browsingContext.navigate')[1], { context: 'tab1', url: 'file:///page.html', wait: 'none' });
  assert.equal(await page.evaluate('1'), 'on tab1', 'asked again through the move until it said complete');
  assert.equal(count(ff.calls, 'browsingContext.create'), 1);
});

test('a lost context in a tab Firefox still lists is a move: the step runs again on the same tab, no new load', async () => {
  const ff = fakeFirefox({ moves: 1 });
  const page = await bidiPage(ff.send, 'file:///page.html', fast);
  assert.equal(await page.evaluate('1'), 'on tab1', 'still on its own tab');
  assert.equal(count(ff.calls, 'browsingContext.create'), 1, 'no tab opened again, so no second move to meet');
  assert.equal(count(ff.calls, 'browsingContext.navigate'), 1);
});

// GitHub's Windows runners: the tab stayed listed, and every retry on it met the loss again.
test('a second loss in one step opens a fresh tab, even when Firefox still lists the old one', async () => {
  const ff = fakeFirefox({ moves: 2 });
  const page = await bidiPage(ff.send, 'file:///page.html', fast);
  assert.equal(await page.evaluate('1'), 'on tab2');
  assert.equal(count(ff.calls, 'browsingContext.create'), 2);
});

test('a tab Firefox no longer lists is opened again at the same page and width, and the step runs again', async () => {
  const ff = fakeFirefox({ closes: 1 });
  const page = await bidiPage(ff.send, 'file:///page.html', { width: 1280, height: 800, ...fast });
  await page.setViewport(375, 812);
  assert.equal(await page.evaluate('1'), 'on tab2');
  assert.deepEqual(ff.calls.filter(([m]) => m === 'browsingContext.navigate').map(([, p]) => p.url), ['file:///page.html', 'file:///page.html']);
  assert.deepEqual(ff.calls.filter(([m]) => m === 'browsingContext.setViewport').at(-1)[1].viewport, { width: 375, height: 812 }, 'at the width it was at');
});

test('a step that keeps meeting the loss ends after its goes, and says so', async () => {
  const ff = fakeFirefox({ moves: 99 });
  const page = await bidiPage(ff.send, 'file:///page.html', fast);
  await assert.rejects(page.evaluate('1'), /DiscardedBrowsingContext.*\(met 3 times in one step: waited on the same tab, then opened a new tab, then opened a new tab\)/);
  assert.equal(ff.calls.filter(([m, p]) => m === 'script.evaluate' && p.expression === '1').length, 3);
});

test('every step has goes of its own: three steps each meeting a move all come through', async () => {
  let tries = 0;
  const ff = fakeFirefox();
  const send = async (method, params = {}) => {
    if (method === 'script.evaluate' && params.expression !== 'document.readyState' && ++tries % 2 === 1) throw new Error(LOST);
    return ff.send(method, params);
  };
  const page = await bidiPage(send, 'file:///page.html', fast);
  for (const x of ['1', '2', '3']) assert.equal(await page.evaluate(x), 'on tab1');
});

test('a page that never finishes loading is said, not waited on for ever', async () => {
  const ff = fakeFirefox({ never: true });
  await assert.rejects(bidiPage(ff.send, 'file:///page.html', { wait: { waitMs: 50, everyMs: 1 } }), /did not finish loading in Firefox/);
  assert.ok(ff.calls.some(([m]) => m === 'browsingContext.close'), 'its tab is closed');
});

// GitHub's Windows runners carry six suites at once, and there a navigate asked with `wait: 'none'` went thirty
// seconds without an answer. Nothing matched it, so the step failed where a lost context would have been tried again,
// and the run read as a broken engine on a machine that was only busy. Seen on Linux too, under the same load.
test('a step a busy machine never answered is tried again on the same tab, as a move is', async () => {
  const ff = fakeFirefox({ silent: 1 });
  const page = await bidiPage(ff.send, 'file:///page.html', fast);
  assert.equal(await page.evaluate('1'), 'on tab1', 'still its own tab');
  assert.equal(count(ff.calls, 'browsingContext.create'), 1, 'nothing opened again, so no fresh load to wait for');
});

test('a navigate a busy machine never answered opens the tab again, at the same page', async () => {
  const ff = fakeFirefox({ silentNav: 1 });
  const page = await bidiPage(ff.send, 'file:///page.html', fast);
  assert.equal(await page.evaluate('1'), 'on tab2');
  assert.deepEqual(ff.calls.filter(([m]) => m === 'browsingContext.navigate').map(([, p]) => p.url), ['file:///page.html', 'file:///page.html']);
});

test('a step that goes on unanswered ends after its goes, and says which it made', async () => {
  const ff = fakeFirefox({ silent: 99 });
  const page = await bidiPage(ff.send, 'file:///page.html', fast);
  await assert.rejects(page.evaluate('1'), /no answer within 30s.*\(met 3 times in one step: waited on the same tab, then opened a new tab, then opened a new tab\)/);
});

test('a busy machine and a move in one step are the same fault, and share its goes', async () => {
  const ff = fakeFirefox({ silent: 1, moves: 1 });
  const page = await bidiPage(ff.send, 'file:///page.html', fast);
  assert.equal(await page.evaluate('1'), 'on tab2', 'one go on its own tab, then a fresh one');
});

// GitHub's Windows runners, 24 November 2026: a Firefox in which every new tab lost its context as it loaded.
test('a Firefox that loses every tab is started again, and one that can hold none stops after its restarts', async () => {
  const { firefoxPages } = await import('../lib/page-driver.mjs');
  const LOST_FF = () => ({ send: async (m) => { if (m === 'browsingContext.create') return { context: 't' }; if (m === 'browsingContext.getTree') throw new Error(LOST); if (m === 'browsingContext.navigate') throw new Error(LOST); return {}; } });
  const GOOD_FF = () => fakeFirefox().send;
  let starts = 0, killed = 0;
  const start = (bad) => async () => { starts++; return { b: { kill: () => { killed++; } }, bidi: { close: async () => {}, send: (bad(starts) ? LOST_FF() : { send: GOOD_FF() }).send } }; };
  const ff = await firefoxPages(start((n) => n === 1), { restarts: 2 });
  const page = await ff.page('file:///page.html', fast);
  assert.equal(await page.evaluate('1'), 'on tab1', 'drawn in the second Firefox');
  assert.equal(starts, 2); assert.equal(killed, 1, 'the lost Firefox is closed');
  starts = 0;
  const never = await firefoxPages(start(() => true), { restarts: 2 });
  await assert.rejects(never.page('file:///page.html', fast), /DiscardedBrowsingContext/);
  assert.equal(starts, 3, 'the first and two restarts, then it says so');
});

// A step that kept meeting the same fault escalates (page-driver.mjs): a Firefox that answered nothing is no more use
// than one that lost every tab, and both are met by starting it again rather than failing the person's run.
test('a Firefox that answers nothing is started again, and one that never does stops after its restarts', async () => {
  const { firefoxPages } = await import('../lib/page-driver.mjs');
  const SILENT_FF = () => ({ send: async (m) => { if (m === 'browsingContext.create') return { context: 't' }; throw new Error(UNANSWERED(m)); } });
  const GOOD_FF = () => fakeFirefox().send;
  let starts = 0, killed = 0;
  const start = (bad) => async () => { starts++; return { b: { kill: () => { killed++; } }, bidi: { close: async () => {}, send: (bad(starts) ? SILENT_FF() : { send: GOOD_FF() }).send } }; };
  const ff = await firefoxPages(start((n) => n === 1), { restarts: 2 });
  const page = await ff.page('file:///page.html', fast);
  assert.equal(await page.evaluate('1'), 'on tab1', 'drawn in the second Firefox');
  assert.equal(starts, 2); assert.equal(killed, 1, 'the silent Firefox is closed');
  starts = 0;
  const never = await firefoxPages(start(() => true), { restarts: 2 });
  await assert.rejects(never.page('file:///page.html', fast), /no answer within/);
  assert.equal(starts, 3, 'the first and two restarts, then it says so');
});
