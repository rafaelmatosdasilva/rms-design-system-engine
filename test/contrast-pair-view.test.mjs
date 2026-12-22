// Each line of a contrast task's What to do is one failing pair's change, and it opens on that pair's pictures
// (pairFolds, 30-its-accessibility.js): the text on its background in each mode, now and with the colour proposed at its
// opacity, the contrast under each. A pair no colour passes shows only how it is now. Each token is named as the person
// who acts names it. The Accessibility table keeps one row per criterion, so its counts are unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('in Chrome: each line of a contrast task\'s What to do opens on its pair, before and after, in every mode', { timeout: budget(300000) }, async (t) => {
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
      const todo = [...m.querySelectorAll('.pg-inspect')].find((k) => k.querySelector('.pg-inspect-head')?.textContent.trim() === 'What to do');
      return { who: tr.cells[3].textContent.trim(), heads: [...m.querySelectorAll('.pg-inspect-head')].map((h) => h.textContent.trim()),
        pills: [...todo.querySelectorAll('code.cc-name')].map((n) => n.textContent),
        fix: [...m.querySelectorAll('[data-copy]')].map((b) => [b.textContent.trim(), b.getAttribute('data-copy')]),
        folds: [...todo.querySelectorAll('details.cc-acc')].map((d) => ({ open: d.open, line: d.querySelector('summary').textContent.trim(),
          modes: [...d.querySelectorAll('.cc-pair-mode')].map((md) => ({ mode: md.querySelector('.cc-pair-mode-name').textContent,
            tiles: [...md.querySelectorAll('.cc-pair-tile')].map((x) => [getComputedStyle(x.firstElementChild).color, getComputedStyle(x).backgroundColor]),
            said: [...md.querySelectorAll('figcaption')].map((f) => f.textContent), struck: [...md.querySelectorAll('.cc-pair-ratio.is-fail')].length })) })),
        words: todo.textContent };
    })()`;
    const seen = await run(open);
    assert.ok(seen, 'its panel opened');
    // What to do leads and the task's number follows it: no card repeats the pairs.
    assert.deepEqual(seen.heads.slice(0, 2), ['What to do', 'Task nr']);
    assert.ok(!seen.heads.some((h) => /pair/i.test(h)));
    // A colour pair Figma found is the designer's, named as Figma names it.
    assert.equal(seen.who, 'A designer, in Figma');
    assert.deepEqual(seen.pills, ['text/strong/color', 'text/default/color']);
    // Its fix goes to the person's agent, in Figma for a designer's task, never written by the page itself.
    assert.deepEqual(seen.fix.map((b) => b[0]), ['Fix in Figma']);
    assert.match(seen.fix[0][1], /^In Figma, fix the colour contrast of badge \(WCAG 1\.4\.3\): Use text\/strong\/color at 65% instead of text\/default\/color .*ask me before writing anything in Figma\.$/);
    // The line is the pair: it opens, closed at first, on the pictures in each mode, in the pair's own colours.
    assert.equal(seen.folds.length, 1);
    const [fold] = seen.folds;
    assert.equal(fold.open, false, 'closed at first');
    assert.match(fold.line, /^Use text\/strong\/color at 65% instead of text\/default\/color/);
    assert.deepEqual(fold.modes.map((m) => m.mode), ['Light', 'Dark']);
    assert.deepEqual(fold.modes[0].tiles, [['rgb(154, 154, 154)', 'rgb(255, 255, 255)'], ['rgba(32, 40, 48, 0.65)', 'rgb(255, 255, 255)']]);
    assert.deepEqual(fold.modes[1].tiles, [['rgb(74, 74, 74)', 'rgb(14, 20, 26)'], ['rgba(244, 247, 250, 0.65)', 'rgb(14, 20, 26)']]);
    assert.deepEqual(fold.modes[0].said, ['Now2.81:1 fails', 'After4.77:1 passes']);
    assert.deepEqual(fold.modes.map((m) => m.struck), [1, 1], 'only the contrast that fails is struck through');
    assert.equal(await run(`(async () => { const d = document.querySelector('#cc-row-panel details.cc-acc'); d.querySelector('summary').click(); await new Promise((r) => setTimeout(r, 100)); return d.open; })()`), true, 'the line opens');
    // A developer's task names the code's own variables. Three pairs, one of them borrowed and one no colour passes:
    // each line opens on its own pair, and the one nothing passes shows only how it is now.
    const assets = join(dirname(page), 'assets'), dataFile = join(assets, readdirSync(assets).find((f) => /^index\.data\..*\.js$/.test(f)));
    writeFileSync(dataFile, readFileSync(dataFile, 'utf8') + `;(function (D) {
      const c = D.components.find((x) => x.name === 'badge'), f = c.a11yFindings.find((x) => x.pair), s = D.contrastSwaps, x = s[0];
      D.allVars.find((v) => v.figma === 'text/strong/color').var = '--hb-text-strong';
      f.who = 'code'; f.todo = f.todo.replace('In Figma,', 'In the code,');
      const on = f.pair[1];
      c.a11yFindings.push({ ...f, pair: ['text/muted/color', on], todo: 'In the code, use \`chip/label/color\` instead of \`text/muted/color\`. Borrowed from \`chip\`.' });
      c.a11yFindings.push({ ...f, pair: ['text/faint/color', on], todo: 'In the code, no colour the system has passes here in every mode, at any opacity.' });
      s.push({ ...x, id: 'b', now: { token: 'text/muted/color', value: null }, proposed: { token: 'chip/label/color', rank: 'borrowed', borrowed: 'chip' } });
      s.push({ ...x, id: 'g', now: { token: 'text/faint/color', value: null }, proposed: null, gap: true, after: {}, colours: { light: { now: '#cccccc', on: '#ffffff' } } });
    })(self.CC_DATA);`);
    await run('location.reload()');
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    assert.equal(await waitForTrue(send, sessionId, `!!(${row})`, { attempts: 600 }), true);
    const dev = await run(open);
    assert.equal(dev.who, 'A developer, in the code');
    assert.deepEqual(dev.fix.map((b) => b[0]), ['Fix in code']);
    assert.match(dev.fix[0][1], /^In the code, fix the colour contrast of badge .*--hb-text-strong.*Hand each change back as a patch for a person to apply, and change no code yourself\.$/);
    assert.deepEqual(dev.pills.slice(0, 2), ['--hb-text-strong', '--hb-text-default'], 'a developer\'s task names the code\'s variables');
    assert.equal(dev.folds.length, 3, 'each line opens on its own pair');
    assert.match(dev.folds[0].line, /^Use --hb-text-strong at 65%/);
    assert.match(dev.folds[1].line, /Borrowed from chip/);
    assert.equal(dev.folds[1].modes[0].tiles.length, 2, 'now and after');
    assert.match(dev.folds[2].line, /^No colour the system has passes here/);
    assert.deepEqual(dev.folds[2].modes.map((m) => m.tiles.length), [1], 'only the pair as it is now');
    assert.ok(!/;/.test(dev.words), 'no ";" in the control center\'s own words');
    // Found in Figma and failing in the code too: two tasks, Figma's first by a designer, then the code's by a
    // developer, each with only its own side's names and its own Fix button.
    writeFileSync(dataFile, readFileSync(dataFile, 'utf8') + `;(function (D) {
      const c = D.components.find((x) => x.name === 'badge');
      c.a11yFindings.forEach((x) => { if (x.pair) { x.who = 'figma'; x.todo = x.todo.replace('In the code,', 'In Figma,'); } });
      const f = c.a11yFindings.find((x) => x.pair);
      c.a11yFindings.push({ wcag: f.wcag, what: '1.5:1 on Label, needs 4.5:1.', from: 'Tested on badge at the last audit' });
    })(self.CC_DATA);`);
    await run('location.reload()');
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    assert.equal(await waitForTrue(send, sessionId, `!!(${row})`, { attempts: 600 }), true);
    assert.deepEqual(await run(`[...document.querySelectorAll('#accessibility tr[data-row-detail]')].filter((tr) => /1\\.4\\.3/.test(tr.textContent) && /badge/.test(tr.textContent)).map((tr) => tr.cells[3].textContent.trim())`),
      ['A designer, in Figma', 'A developer, in the code'], 'one task each, Figma\'s first');
    const two = await run(`(async () => {
      const out = [];
      for (const tr of [...document.querySelectorAll('#accessibility tr[data-row-detail]')].filter((x) => /1\\.4\\.3/.test(x.textContent) && /badge/.test(x.textContent))) {
        document.querySelector('#cc-row-panel')?._shut?.();
        tr.scrollIntoView(); tr.cells[2].click(); await new Promise((r) => setTimeout(r, 400));
        const m = document.querySelector('#cc-row-panel:not([hidden])');
        const todo = [...m.querySelectorAll('.pg-inspect')].find((k) => k.querySelector('.pg-inspect-head')?.textContent.trim() === 'What to do');
        out.push({ pills: [...todo.querySelectorAll('code.cc-name')].map((n) => n.textContent), fix: [...m.querySelectorAll('[data-copy]')].map((b) => [b.textContent.trim(), b.getAttribute('data-copy')]), folds: todo.querySelectorAll('details.cc-acc').length });
      }
      return out;
    })()`);
    assert.deepEqual(two.map((x) => x.fix.map((b) => b[0])), [['Fix in Figma'], ['Fix in code']]);
    assert.ok(two[0].pills.includes('text/strong/color') && !two[0].pills.includes('--hb-text-strong'), 'the designer\'s task names Figma\'s variables');
    assert.ok(two[1].pills.includes('--hb-text-strong') && !two[1].pills.includes('text/strong/color'), 'the developer\'s task names the code\'s');
    assert.match(two[0].fix[0][1], /^In Figma, fix the colour contrast of badge \(WCAG 1\.4\.3\): Change 3 colours to ones the system already has: Use text\/strong\/color at 65% instead of text\/default\/color/);
    assert.ok(!/ ,/.test(two[0].fix[0][1]), 'names read as words, with no space before a comma');
    assert.ok(two.every((x) => x.folds === 3), 'each side\'s lines open on their pairs');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
