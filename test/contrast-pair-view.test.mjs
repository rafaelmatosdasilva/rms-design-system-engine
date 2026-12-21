// A contrast task's panel draws each failing pair on its own (contrastPairCards, 30-its-accessibility.js): the text on
// its background in each mode, now and with the colour proposed at its opacity, the contrast under each, and one short
// line naming the token to use, each name a pill. A pair no colour passes says so, with no picture of a proposal. The
// Accessibility table keeps one row per criterion, so its counts are unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('in Chrome: a contrast task\'s panel shows each failing pair, before and after, in every mode', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-contrast-pairs-');
  cpSync(HARBOR, dir, { recursive: true });
  // The badge draws its words in a grey that fails in both modes, and the system has a stronger text colour that passes
  // at an opacity.
  const varsPath = join(dir, 'figma', 'vars.snapshot.json'), vars = JSON.parse(readFileSync(varsPath, 'utf8'));
  Object.assign(vars.color.light, { 'text/default/color': '#9a9a9a', 'text/strong/color': '#202830' });
  Object.assign(vars.color.dark, { 'text/default/color': '#4a4a4a', 'text/strong/color': '#f4f7fa' });
  writeFileSync(varsPath, JSON.stringify(vars, null, 2));
  const structPath = join(dir, 'figma', 'structure.snapshot.json'), struct = JSON.parse(readFileSync(structPath, 'utf8'));
  struct.components.badge.drawnOn = [{ fg: 'text/default/color', on: 'surface/base/color' }];
  writeFileSync(structPath, JSON.stringify(struct, null, 2));
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#accessibility`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const row = `[...document.querySelectorAll('#accessibility tr[data-row-detail]')].find((tr) => /1\\.4\\.3/.test(tr.textContent) && /badge/.test(tr.textContent) && tr.getAttribute('data-status') === 'todo')`;
    assert.equal(await waitForTrue(send, sessionId, `!!(${row})`, { attempts: 600 }), true, 'the badge\'s contrast task is a row');
    // One row per criterion: the pairs never split the table.
    assert.equal(await run(`[...document.querySelectorAll('#accessibility tr[data-row-detail]')].filter((tr) => /1\\.4\\.3/.test(tr.textContent) && /badge/.test(tr.textContent)).length`), 1);
    const open = `(async () => {
      document.querySelector('#cc-row-panel')?._shut?.();
      const tr = ${row}; tr.scrollIntoView(); tr.cells[2].click(); await new Promise((r) => setTimeout(r, 400));
      const m = document.querySelector('#cc-row-panel:not([hidden])'); if (!m) return null;
      const cards = [...m.querySelectorAll('.pg-inspect')].filter((k) => k.querySelector('.cc-pair-names'));
      const todo = [...m.querySelectorAll('.pg-inspect')].find((k) => k.querySelector('.pg-inspect-head')?.textContent.trim() === 'What to do');
      return { heads: [...m.querySelectorAll('.pg-inspect-head')].map((h) => h.textContent.trim()), todo: todo ? [...todo.querySelectorAll('code.cc-name')].map((n) => n.textContent) : null, links: todo ? [...todo.querySelectorAll('[data-pair-open]')].map((b) => b.textContent) : [], cards: cards.map((k) => ({
        head: k.querySelector('.pg-inspect-head').textContent.trim(), open: k.querySelector('details.cc-pair-acc').open,
        names: [...k.querySelectorAll('.cc-pair-names code.cc-name')].map((n) => n.textContent),
        modes: [...k.querySelectorAll('.cc-pair-mode')].map((md) => ({ mode: md.querySelector('.cc-pair-mode-name').textContent,
          tiles: [...md.querySelectorAll('.cc-pair-tile')].map((x) => [getComputedStyle(x.firstElementChild).color, getComputedStyle(x).backgroundColor]),
          said: [...md.querySelectorAll('figcaption')].map((f) => f.textContent), struck: [...md.querySelectorAll('.cc-pair-ratio.is-fail')].length })),
        use: [...k.querySelectorAll('.cc-pair-use')].map((p) => p.textContent), pills: [...k.querySelectorAll('.cc-pair-use code.cc-name')].map((n) => n.textContent),
        words: k.innerText })) };
    })()`;
    const seen = await run(open);
    assert.ok(seen, 'its panel opened');
    assert.equal(seen.heads[0], 'What to do', 'What to do still leads');
    assert.deepEqual(seen.todo, ['text/strong/color', 'text/default/color'], 'a designer\'s task names Figma\'s variables');
    // A colour pair Figma found is the designer's, even where the browser measured it too.
    assert.equal(await run(`${row}.cells[3].textContent.trim()`), 'A designer, in Figma');
    assert.equal(seen.cards.length, 1);
    // The pairs come right under What to do, the task's number after them.
    assert.deepEqual(seen.heads.slice(0, 3), ['What to do', 'Failing pair', 'Task nr']);
    // Its pictures fold under its names, and What to do's line links to it and opens them.
    assert.equal(seen.cards[0].open, false, 'folded at first');
    assert.deepEqual(seen.links, ['See failing pair']);
    assert.equal(await run(`(async () => { document.querySelector('#cc-row-panel [data-pair-open]').click(); await new Promise((r) => setTimeout(r, 100)); return document.querySelector('#cc-row-panel #cc-pair-0').open; })()`), true);
    const [card] = seen.cards;
    assert.equal(card.head, 'Failing pair');
    assert.deepEqual(card.names, ['text/default/color', 'surface/base/color']);
    assert.deepEqual(card.modes.map((m) => m.mode), ['Light', 'Dark']);
    // Drawn in the pair's own colours, now and after (the proposal at its opacity).
    assert.deepEqual(card.modes[0].tiles, [['rgb(154, 154, 154)', 'rgb(255, 255, 255)'], ['rgba(32, 40, 48, 0.65)', 'rgb(255, 255, 255)']]);
    assert.deepEqual(card.modes[1].tiles, [['rgb(74, 74, 74)', 'rgb(14, 20, 26)'], ['rgba(244, 247, 250, 0.65)', 'rgb(14, 20, 26)']]);
    assert.deepEqual(card.modes[0].said, ['Now2.81:1 fails', 'After4.77:1 passes']);
    assert.deepEqual(card.modes.map((m) => m.struck), [1, 1], 'only the contrast that fails is struck through');
    assert.deepEqual(card.use, ['Use text/strong/color at 65%']);
    assert.deepEqual(card.pills, ['text/strong/color']);
    // A borrowed colour says so, and a pair no colour passes says so, with no picture of a proposal. A pair the browser
    // measured too is shown once, as the side whose person acts found it.
    await run(`(() => { const s = self.CC_DATA.contrastSwaps, x = s[0];
      s.push({ ...x, id: 'twice', from: 'browser', proposed: { token: 'text/other/color', rank: 'role' } });
      s.push({ ...x, id: 'b', now: { token: 'text/muted/color', value: null }, proposed: { token: 'chip/label/color', rank: 'borrowed', borrowed: 'chip' } });
      s.push({ ...x, id: 'g', now: { token: 'text/faint/color', value: null }, proposed: null, gap: true, after: {}, colours: { light: { now: '#cccccc', on: '#ffffff' } } }); })()`);
    const more = await run(open);
    assert.deepEqual(more.cards.map((k) => k.head), ['Failing pair 1 of 3', 'Failing pair 2 of 3', 'Failing pair 3 of 3']);
    assert.deepEqual(more.cards[0].use, ['Use text/strong/color at 65%'], 'the Figma pair, for the designer who acts');
    assert.deepEqual(more.cards[1].use, ['Use chip/label/color', 'Borrowed from chip']);
    assert.deepEqual(more.cards[2].use, ['No colour the system has passes here, at any opacity.']);
    assert.equal(more.cards[2].modes[0].tiles.length, 1, 'only the pair as it is now');
    for (const k of more.cards) assert.ok(!/;/.test(k.words), 'no ";" in the control center\'s own words');
    // A developer's task names the code's own variables, in What to do and in its pairs alike.
    const assets = join(dirname(page), 'assets'), dataFile = join(assets, readdirSync(assets).find((f) => /^index\.data\..*\.js$/.test(f)));
    const data = readFileSync(dataFile, 'utf8');
    const was = '"who":"figma","todo":"In Figma, use `text/strong/color`';
    assert.ok(data.includes(was), 'the finding is a designer\'s as built');
    writeFileSync(dataFile, data.replace(was, '"who":"code","todo":"In the code, use `text/strong/color`').replace(/("figma":"text\/strong\/color","var":)null/, '$1"--hb-text-strong"'));
    await run('location.reload()');
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    assert.equal(await waitForTrue(send, sessionId, `!!(${row})`, { attempts: 600 }), true);
    const dev = await run(open);
    assert.deepEqual(dev.todo, ['--hb-text-strong', '--hb-text-default'], 'a developer\'s task names the code\'s variables');
    assert.equal(await run(`${row}.cells[3].textContent.trim()`), 'A developer, in the code');
    assert.deepEqual(dev.cards[0].use, ['Use --hb-text-strong at 65%']);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
