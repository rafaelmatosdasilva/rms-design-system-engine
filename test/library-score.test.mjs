// The Figma library's health in one number (library-score.mjs), and a component no product uses (need-rules.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from './helpers.mjs';
import { scoreOf, withHistory } from '../lib/library-score.mjs';
import { needRules } from '../lib/need-rules.mjs';

test('a score from the rules the team keeps, each kind averaged, the kinds averaged', () => {
  const s = scoreOf([
    { area: 'naming', status: 'rule', follows: 10, of: 10 }, { area: 'naming', status: 'fix', follows: 8, of: 10 },
    { area: 'layout', status: 'fix', follows: 6, of: 10 },
    // Still to decide, or reading nothing: counts for nothing.
    { area: 'layout', status: 'decide', follows: 0, of: 10 }, { area: 'variables', status: 'rule', follows: 0, of: 0 },
  ]);
  assert.deepEqual(s, { score: 75, areas: [{ area: 'Structure', score: 60, rules: 1 }, { area: 'Naming', score: 90, rules: 2 }] }, 'each area once, as the Rules page names it');
  assert.equal(scoreOf([{ area: 'naming', status: 'decide', follows: 1, of: 2 }]), null, 'nothing kept, no score');
});

test('the history keeps one score a day and says the last other day\'s', () => {
  const file = join(tempDir('score-'), 'library-score.json');
  const s = (n) => ({ score: n, areas: [{ area: 'naming', score: n, rules: 1 }] });
  assert.equal(withHistory(file, '2026-11-01T10:00:00Z', s(70)).previous, undefined, 'the first build has nothing to compare');
  withHistory(file, '2026-11-01T18:00:00Z', s(72));
  assert.deepEqual(withHistory(file, '2026-11-08T09:00:00Z', s(80)).previous, { at: '2026-11-01T18:00:00Z', score: 72 }, 'the day\'s last');
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).map((e) => e.score), [72, 80], 'one entry a day');
});

test('a component the code builds that no product uses, when the catalog knows the products', () => {
  const props = { button: { properties: {} }, chip: { properties: {} }, tag: { properties: {} } };
  const used = { products: [{ name: 'Banking app' }] }, own = { products: [{ name: 'Control center', own: true }] };
  const r = needRules({ props, usage: { button: used, chip: used, tag: own } }).find((x) => x.id === 'component-in-products');
  assert.deepEqual(r.items.filter((i) => !i.fits).map((i) => [i.component, i.value]), [['tag', 'no product\'s code uses it']], 'the system\'s own pages are not a product');
  assert.equal(needRules({ props, usage: { button: used } }).some((x) => x.id === 'component-in-products'), false, 'too little known');
  assert.equal(needRules({ props }).some((x) => x.id === 'component-in-products'), false, 'no catalog, nothing said');
});

test('in Chrome: the Rules page opens with a card a source: one bold bar of every state, what is left in words, the count at its foot, above the filters', { timeout: 300000 }, async (t) => {
  const { cpSync } = await import('node:fs'), { spawnSync } = await import('node:child_process'), { dirname } = await import('node:path'), { fileURLToPath } = await import('node:url');
  const ENGINE = dirname(dirname(fileURLToPath(import.meta.url))), dir = tempDir('cc-score-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out', 'control-center', 'index.html')}#rules`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#rules .cc-cx-score')`, { attempts: 200 }), true, 'the cards are on the Rules page');
    const run = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true }, sessionId)).result.value;
    const got = await run(`(() => { const cards = [...document.querySelectorAll('#rules .cc-cx-score')];
      return { titles: cards.map((k) => k.querySelector('.cc-health-label').textContent), pct: cards.map((k) => (/^\\d+%/.exec(k.querySelector('.cc-health-num').textContent) || [''])[0]),
        segs: cards.map((k) => [...k.querySelectorAll('.cc-bold-bar > span')].map((s) => s.className)), words: cards.map((k) => [...k.querySelectorAll('.cc-bold-words > span')].map((s) => s.className)),
        foot: cards.map((k) => (k.querySelector('.cc-health-go > .cc-health-done') || {}).textContent || ''), rings: cards.reduce((n, k) => n + k.querySelectorAll('.cc-cx-ring, .cc-cx-score-areas').length, 0),
        tables: cards.reduce((n, k) => n + k.querySelectorAll('table').length, 0),
        aboveFilters: !!document.querySelector('#rules .cc-health-box + .cc-todo-head'), sameAsStatus: cards.every((k) => k.classList.contains('cc-health-tile')) }; })()`);
    assert.ok(got.titles.length >= 1 && got.titles.every((x) => /^(Figma|Code)$/.test(x)), 'each card is titled by its source alone: ' + got.titles);
    assert.ok(got.pct.every((x) => /^\d+%$/.test(x)), 'the share done, big');
    // One bold bar a card in the colours of its states, the words under it for what is left, the count at its foot (the
    // owner's, 1 December 2026, in place of a ring and a bar per area).
    assert.ok(got.segs.every((s) => s.length >= 1 && s.every((c) => /^is-(done|check|fix)$/.test(c))), 'every state a part of the bold bar: ' + JSON.stringify(got.segs));
    assert.deepEqual(got.words, got.segs.map((s) => s.filter((c) => c !== 'is-done')), 'a line under the bar for each state it draws besides done');
    assert.ok(got.foot.every((x) => /^\d+ of \d+ done$/.test(x)), 'the count at the foot: ' + got.foot);
    assert.equal(got.rings, 0, 'no ring and no bar per area');
    assert.equal(got.tables, 0, 'a card, never a table');
    assert.equal(got.aboveFilters, true, 'above the filters');
    assert.equal(got.sameAsStatus, true, 'the Status page\'s own card');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
