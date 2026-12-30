// The Rules page's draft: the components a rule's suggestion changes, grouped by the change they take, so a change
// several take is said once; a list, never a table inside the rules' own table; and a component a Figma rule changes
// opens in Figma, where a person checks it, with Figma's mark.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { constructionView } from '../lib/construction-page.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('the view carries a Figma link only for a component a Figma rule changes', () => {
  const v = constructionView({ grammar: [{ id: 'description', says: 'x', toFix: [{ component: 'chip', value: '' }] }], code: [{ id: 'raw', side: 'code', says: 'y', toFix: [{ component: 'card', value: '' }] }],
    figmaUrls: { chip: 'https://www.figma.com/design/K?node-id=1-2', card: 'https://www.figma.com/design/K?node-id=3-4', tag: 'https://www.figma.com/design/K?node-id=5-6' } });
  assert.deepEqual(v.figmaUrls, { chip: 'https://www.figma.com/design/K?node-id=1-2' }, 'the code rule\'s card and the unnamed tag are left out');
  assert.equal(constructionView({ grammar: [{ id: 'd', says: 'x', toFix: [] }] }).figmaUrls, undefined);
  // Only a Figma task's component: a rule that says no side is not one.
  assert.equal(constructionView({ code: [{ id: 'r', says: 'z', toFix: [{ component: 'chip', value: '' }] }], figmaUrls: { chip: 'https://www.figma.com/design/K?node-id=1-2' } }).figmaUrls, undefined);
});

test('a rule\'s draft: each change said once above its components, each a Figma link, no table inside', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-rules-draft-');
  cpSync(HARBOR, dir, { recursive: true });
  const cfgPath = join(dir, 'ds-config.json'), cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  writeFileSync(cfgPath, JSON.stringify({ ...cfg, figmaFileKey: 'AbCd1234' }, null, 2));
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  // A rule read on both sides, with a status each: put in the page's data.
  const assets = join(dirname(page), 'assets'), dataFile = readdirSync(assets).find((f) => /^index\.data\..*\.js$/.test(f)), data = readFileSync(join(assets, dataFile), 'utf8');
  const both = (id, side, status) => JSON.stringify({ id, side, says: 'Read on both sides', status, follows: 6, of: 10, share: 0.6, area: 'variables', by: 'majority', who: side, todo: 'Change it.', toFix: [{ component: 'badge', value: 'x' }] });
  assert.ok(data.includes('"construction":{"rules":['), 'the page carries its rules');
  writeFileSync(join(assets, dataFile), data.replace('"construction":{"rules":[', () => `"construction":{"rules":[${both('t-both', 'figma', 'decide')},${both('code-t-both', 'code', 'fix')},`));
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#rules`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#rules .cc-cx-table tbody tr')`, { attempts: 200 }), true, 'the Rules table has its rows');
    // A rule read on both sides is two rows, each with its status and its panel. Where the Source column has no room, the
    // side is said under the name, on such rows alone; beside the column it would be said twice.
    const named = `[...document.querySelectorAll('#rules tr.cc-row-open')].map((x) => ({ says: x.cells[0].querySelector('strong').textContent, source: x.cells[2].getClientRects().length > 0, side: x.cells[2].textContent.trim(), under: [...x.cells[0].querySelectorAll('.cc-cx-in')].filter((s) => s.getClientRects().length).map((s) => s.textContent), status: x.cells[5].textContent.trim() }))`;
    for (const [width, says] of [[1440, false], [390, true]]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
      assert.equal(await waitForTrue(send, sessionId, `${named}.every((x) => x.source === ${!says})`, { attempts: 100 }), true, `${width}px: the Source column is ${says ? 'dropped' : 'shown'}`);
      const rows = await run(named);
      assert.deepEqual(rows.filter((x) => x.says === 'Read on both sides').map((x) => [x.status, x.under]).sort(), [['Decide', says ? ['In Figma'] : []], ['Fix', says ? ['In the code'] : []]], `${width}px`);
      const twin = (x) => rows.some((y) => y.says === x.says && y.side !== x.side);
      assert.ok(rows.some((x) => !twin(x)), 'the page has rules read on one side'); for (const x of rows) assert.equal(x.under.length, says && twin(x) ? 1 : 0, `${width}px, ${x.says} (${x.side})`);
    }
    await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
    // Each rule's draft, opened from its row: a list, never a table inside the rules' table; each change said once, above
    // the components that take it; each component a link to its node in the Figma file, with Figma's mark.
    const rules = await run(`[...document.querySelectorAll('#rules tr.cc-row-open')].map((x) => x.cells[0].textContent.trim())`);
    // By the row's place in the table, a number: the page is never handed a rule's words to run as code.
    const draftOf = (rule) => run(`(() => { const tr = [...document.querySelectorAll('#rules tr.cc-row-open')][${Number(rules.indexOf(rule))}]; if (!tr) return null; tr.cells[0].click();
      const d = document.querySelector('#cc-cx-panel .cc-cx-changes'); if (!d) return { none: true };
      const boxed = [d, ...d.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return ['Top', 'Right', 'Bottom', 'Left'].every((k) => parseFloat(s['border' + k + 'Width']) > 0 && s['border' + k + 'Style'] !== 'none'); }).length;
      // See in Figma sits in the Source card, with where it was read (the owner's, 22 December 2026).
      const lead = document.querySelector('#cc-cx-panel .cc-lead-card'), src = [...document.querySelectorAll('#cc-cx-panel .pg-inspect')].find((c) => c.querySelector('.pg-inspect-head')?.textContent.trim() === 'Source'), see = src && src.querySelector('[data-see="cc-cx-figma"]');
      const rows = [...d.querySelectorAll('.cc-cx-rows > li.cc-cx-row:not(.cc-cx-row--head)')];
      return { tables: d.querySelectorAll('table').length, boxed, head: [...d.querySelectorAll('.cc-cx-row--head > span')].map((s) => s.textContent),
        lined: rows.slice(1).every((li) => parseFloat(getComputedStyle(li).borderTopWidth) > 0),
        apply: !!(lead && /Apply/.test(lead.textContent)), see: see ? [see.textContent.trim(), see.getAttribute('href'), see.target] : null,
        rows: rows.map((li) => { const a = li.querySelector('a'); return [a ? a.textContent : li.firstElementChild.textContent, a && a.getAttribute('href'), a && a.target, !!(a && a.querySelector('svg')), li.lastElementChild.textContent]; }) }; })()`);
    const layout = rules.find((x) => /auto layout/.test(x)), described = rules.find((x) => /description in Figma/.test(x));
    assert.ok(layout && described, 'both rules are on the page');
    for (const [rule, comps] of [[described, ['iconButton']], [layout, ['badge', 'button', 'iconButton']]]) {
      const draft = await draftOf(rule);
      assert.equal(draft.tables, 0, `${rule}: labelled values, never a table inside the rules' table`);
      assert.equal(draft.boxed, 0, `${rule}: nor a box drawn as one, inside the panel's card`);
      // A list of items, one component a row, a line between rows, the labels once above (the owner's, 16 November 2026).
      // Each component, its change under it, inside What to do: no column heads to read across (the owner's, 15 December 2026).
      assert.deepEqual(draft.head, [], `${rule}: no column heads`);
      assert.equal(draft.lined, true, `${rule}: a line between rows`);
      assert.ok(draft.rows.every((x) => x[4].trim()), `${rule}: every row says what to do on it`);
      assert.deepEqual(draft.rows.map(([n]) => n).sort(), comps, `${rule}: every component it changes, once`);
      // Nothing is written in Figma: no Apply, only See in Figma, the component's node when it is one, else the file.
      assert.equal(draft.apply, false, `${rule}: no button that applies it`);
      assert.equal(draft.see?.[0], 'See in Figma', `${rule}: See in Figma with its Source`);
      assert.match(draft.see[1], comps.length === 1 ? /^https:\/\/www\.figma\.com\/design\/AbCd1234\?node-id=\d+-\d+$/ : /^https:\/\/www\.figma\.com\/design\/AbCd1234$/, `${rule}: its node, else the file`);
      assert.equal(draft.see[2], '_blank', 'in a tab of its own');
      for (const [n, href, target, mark] of draft.rows) {
        assert.match(href ?? '', /^https:\/\/www\.figma\.com\/design\/AbCd1234\?node-id=\d+-\d+$/, `${n} opens its node in the Figma file`);
        assert.equal(target, '_blank', 'in a tab of its own');
        assert.equal(mark, true, 'with Figma\'s mark');
      }
    }
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});

test('nothing the Rules panel draws is a table: it opens from a row of the rules\' table', () => {
  const src = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '07-second-in-the-list.js'), 'utf8');
  const start = src.indexOf('var panel = function'), end = src.indexOf("m.querySelector('.cc-row-detail').innerHTML = sidePanelPage", start);
  assert.ok(start > 0 && end > start, 'the Rules panel is where it was');
  assert.equal(/<table/.test(src.slice(start, end)), false, 'the draft and a family\'s ways are lists');
});
