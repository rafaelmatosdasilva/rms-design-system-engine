// Each line of a contrast task's What to do is one failing pair's change, with that pair's pictures shown under it
// (pairFolds, 30-its-accessibility.js): the text on its background in each mode, now and with the colour proposed at its
// opacity, the contrast under each. A pair no colour passes shows only how it is now. Each token is named as the person
// where it is fixed names it. The Accessibility table keeps one row per criterion, so its counts are unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('in Chrome: each line of a contrast task\'s What to do shows its pair, before and after, in every mode', { timeout: budget(300000) }, async (t) => {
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
    // The page as it is still answers while the new one loads: it is marked, so only the new one counts as loaded.
    const again = async () => {
      await send('Runtime.evaluate', { expression: 'window.__before = true; location.reload()' }, sessionId);
      assert.ok(await waitForTrue(send, sessionId, `!window.__before && ${FILE_PAGE_LOADED}`, { attempts: 600, tolerateErrors: true }), 'the page loaded again');
    };
    const row = `[...document.querySelectorAll('#accessibility tr[data-row-detail]')].find((tr) => /1\\.4\\.3/.test(tr.textContent) && /badge/.test(tr.textContent) && tr.getAttribute('data-status') === 'todo')`;
    assert.equal(await waitForTrue(send, sessionId, `!!(${row})`, { attempts: 600 }), true, 'the badge\'s contrast task is a row');
    // One row per criterion: the pairs never split the table.
    assert.equal(await run(`[...document.querySelectorAll('#accessibility tr[data-row-detail]')].filter((tr) => /1\\.4\\.3/.test(tr.textContent) && /badge/.test(tr.textContent)).length`), 1);
    const open = `(async () => {
      document.querySelector('#cc-row-panel')?._shut?.();
      const tr = ${row}; tr.scrollIntoView(); tr.cells[2].click(); await new Promise((r) => setTimeout(r, 400));
      const m = document.querySelector('#cc-row-panel:not([hidden])'); if (!m) return null;
      const todo = [...m.querySelectorAll('.pg-inspect')].find((k) => k.querySelector('.pg-inspect-head')?.textContent.trim() === 'What to do');
      const det = m.querySelector('.cc-row-detail');
      return { sideways: det.scrollWidth - det.clientWidth, who: tr.cells[3].textContent.trim(), heads: [...m.querySelectorAll('.pg-inspect-head')].map((h) => h.textContent.trim()),
        pills: [...todo.querySelectorAll('code.cc-name')].map((n) => n.textContent),
        fix: [...m.querySelectorAll('[data-copy]')].map((b) => [b.textContent.trim(), b.getAttribute('data-copy')]),
        folds: [...todo.querySelectorAll('.cc-pair')].map((d) => {
          // The pair's rows: each mode's name, then its pictures until the next mode's name.
          const modes = []; for (const el of d.children) { if (el.matches('.cc-pair-note')) continue; if (el.matches('.cc-pair-mode-name')) modes.push({ mode: el.textContent, tiles: [], said: [], struck: 0 }); else if (modes.length) {
            for (const x of el.querySelectorAll('.cc-pair-tile')) modes.at(-1).tiles.push([getComputedStyle(x.firstElementChild).color, getComputedStyle(x).backgroundColor]);
            for (const r of el.querySelectorAll('.cc-pair-ratio')) { modes.at(-1).said.push(r.textContent); if (r.matches('.is-fail')) modes.at(-1).struck++; } } }
          return { shown: d.offsetHeight > 0, names: [...d.querySelectorAll('.cc-pair-name')].map((n) => n.textContent.trim()), none: d.querySelector('.cc-pair-none')?.textContent ?? null,
            note: d.querySelector('.cc-pair-note')?.textContent ?? null, modes };
        }),
        words: todo.textContent };
    })()`;
    const seen = await run(open);
    assert.ok(seen, 'its panel opened');
    // What to do leads and the task's number follows it: no card repeats the pairs.
    assert.deepEqual(seen.heads.slice(0, 2), ['What to do', 'Task nr']);
    assert.ok(!seen.heads.some((h) => /pair/i.test(h)));
    // A colour pair Figma found is the designer's, named as Figma names it.
    assert.equal(seen.who, 'In Figma');
    assert.ok(seen.sideways <= 1, `the panel never scrolls sideways (${seen.sideways}px over)`);
    assert.deepEqual(seen.pills, ['text/default/color', 'text/strong/color'], 'Now names the colour in use, After the one to use');
    // Its fix goes to the person's agent, in Figma for a designer's task, never written by the page itself.
    assert.deepEqual(seen.fix.map((b) => b[0]), ['Fix in Figma', 'Don\'t fix']);
    // Turning it down is a decision, with who and when, as fixing it is.
    assert.match(seen.fix[1][1], /^Don't fix the colour contrast of badge \(WCAG 1\.4\.3\) in Figma, on purpose\. Ask me why, in my own words, then run \S+ --decision badge "The colours of badge in Figma stay as they are, though WCAG 1\.4\.3 fails" --ruled-out ".+" --why "<my words>"\.$/);
    assert.match(seen.fix[0][1], /Once I approve the change, record it: run \S+ --decision badge "The colours of badge in Figma change so WCAG 1\.4\.3 passes"/);
    assert.match(seen.fix[0][1], /^In Figma, fix the colour contrast of badge \(WCAG 1\.4\.3\): Use text\/strong\/color at 65% instead of text\/default\/color\. .*ask me before writing anything in Figma\. Once I approve/);
    // The line shows its pair at once: the pictures in each mode, in the pair's own colours, the words plain.
    assert.equal(seen.folds.length, 1);
    const [fold] = seen.folds;
    assert.equal(fold.shown, true, 'shown at once');
    assert.deepEqual(fold.names, ['Nowtext/default/color', 'Aftertext/strong/colorat 65%'], 'the change itself, each colour named once');
    assert.equal(fold.note, null, 'a colour of its own needs no note');
    assert.deepEqual(fold.modes.map((m) => m.mode), ['Light', 'Dark']);
    assert.deepEqual(fold.modes[0].tiles, [['rgb(154, 154, 154)', 'rgb(255, 255, 255)'], ['rgba(32, 40, 48, 0.65)', 'rgb(255, 255, 255)']]);
    assert.deepEqual(fold.modes[1].tiles, [['rgb(74, 74, 74)', 'rgb(14, 20, 26)'], ['rgba(244, 247, 250, 0.65)', 'rgb(14, 20, 26)']]);
    assert.deepEqual(fold.modes[0].said, ['2.81:1 fails', '4.77:1 passes']);
    assert.deepEqual(fold.modes.map((m) => m.struck), [1, 1], 'only the contrast that fails is struck through');
    // A developer's task names the code's own variables. Three pairs, one of them borrowed and one no colour passes:
    // each line shows its own pair, and the one nothing passes shows only how it is now.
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
    await again();
    assert.equal(await waitForTrue(send, sessionId, `!!(${row})`, { attempts: 600 }), true);
    const dev = await run(open);
    assert.equal(dev.who, 'In the code');
    assert.deepEqual(dev.fix.map((b) => b[0]), ['Fix in code', 'Don\'t fix']);
    assert.match(dev.fix[0][1], /^In the code, fix the colour contrast of badge .*--hb-text-strong.*Hand each change back as a patch for a person to apply, and change no code yourself\. Once I approve the change, record it: run \S+ --decision badge /);
    assert.deepEqual(dev.pills.slice(0, 2), ['--hb-text-default', '--hb-text-strong'], 'a developer\'s task names the code\'s variables');
    assert.equal(dev.folds.length, 3, 'each line shows its own pair');
    assert.deepEqual(dev.folds[0].names, ['Now--hb-text-default', 'After--hb-text-strongat 65%']);
    assert.match(dev.folds[1].note, /^Borrowed from chip, so it changes when that component does\.$/);
    assert.equal(dev.folds[1].modes[0].tiles.length, 2, 'now and after');
    assert.equal(dev.folds[2].none, 'No colour in the system is readable here.');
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
    await again();
    assert.equal(await waitForTrue(send, sessionId, `!!(${row})`, { attempts: 600 }), true);
    assert.deepEqual(await run(`[...document.querySelectorAll('#accessibility tr[data-row-detail]')].filter((tr) => /1\\.4\\.3/.test(tr.textContent) && /badge/.test(tr.textContent)).map((tr) => tr.cells[3].textContent.trim())`),
      ['In Figma', 'In the code'], 'one task each, Figma\'s first');
    const two = await run(`(async () => {
      const out = [];
      for (const tr of [...document.querySelectorAll('#accessibility tr[data-row-detail]')].filter((x) => /1\\.4\\.3/.test(x.textContent) && /badge/.test(x.textContent))) {
        document.querySelector('#cc-row-panel')?._shut?.();
        tr.scrollIntoView(); tr.cells[2].click(); await new Promise((r) => setTimeout(r, 400));
        const m = document.querySelector('#cc-row-panel:not([hidden])');
        const todo = [...m.querySelectorAll('.pg-inspect')].find((k) => k.querySelector('.pg-inspect-head')?.textContent.trim() === 'What to do');
        out.push({ pills: [...todo.querySelectorAll('code.cc-name')].map((n) => n.textContent), fix: [...m.querySelectorAll('[data-copy]')].map((b) => [b.textContent.trim(), b.getAttribute('data-copy')]), folds: todo.querySelectorAll('.cc-pair').length });
      }
      return out;
    })()`);
    assert.deepEqual(two.map((x) => x.fix.map((b) => b[0])), [['Fix in Figma', 'Don\'t fix'], ['Fix in code', 'Don\'t fix']]);
    assert.ok(two[0].pills.includes('text/strong/color') && !two[0].pills.includes('--hb-text-strong'), 'the designer\'s task names Figma\'s variables');
    assert.ok(two[1].pills.includes('--hb-text-strong') && !two[1].pills.includes('text/strong/color'), 'the developer\'s task names the code\'s');
    assert.match(two[0].fix[0][1], /^In Figma, fix the colour contrast of badge \(WCAG 1\.4\.3\): Change 2 colours to ones the system already has\. One has none that passes: Use text\/strong\/color at 65% instead of text\/default\/color/);
    assert.ok(!/ ,/.test(two[0].fix[0][1]), 'names read as words, with no space before a comma');
    assert.ok(two.every((x) => x.folds === 3), 'each side\'s lines show their pairs');
    // A finding the audit's browser made owes the steps of its own kind (wcag21.mjs), a row a place: the size in Figma,
    // then in the code, each with only its own side's words.
    writeFileSync(dataFile, readFileSync(dataFile, 'utf8') + `;(function (D) {
      const c = D.components.find((x) => x.name === 'badge');
      c.a11y.checked = Object.assign({}, c.a11y.checked, { at: '2026-12-01T10:00:00Z', notRead: false, issues: [{ kind: 'target', title: 'One control is too small to press', fix: 'Make it bigger.', wcag: 'WCAG 2.5.8 Target Size (Minimum) (AA)', details: ['a'], items: [{ part: 'a' }] }] });
    })(self.CC_DATA);`);
    await again();
    const sized = `[...document.querySelectorAll('#accessibility tr[data-row-detail]')].filter((tr) => /2\\.5\\.8/.test(tr.textContent) && /badge/.test(tr.textContent) && tr.dataset.status === 'todo')`;
    assert.equal(await waitForTrue(send, sessionId, `${sized}.length > 0`, { attempts: 600 }), true, 'the finding shows');
    const size = await run(`${sized}.map((tr) => { const r = tr._x.r, d = document.createElement('div'); d.innerHTML = r.todo; return [r.who, r.step + ' of ' + r.steps, d.textContent]; })`);
    assert.deepEqual(size.map((x) => x.slice(0, 2)), [['In Figma', '1 of 2'], ['In the code', '2 of 2']]);
    assert.match(size[0][2], /24 by 24 pixels in Figma/);
    assert.doesNotMatch(size[1][2], /Figma/);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
