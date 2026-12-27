// The control center reflows at 320px (WCAG 1.4.10): no page of it is wider than a phone held upright. A bar that
// scrolls sideways (a component's areas) or a code block may scroll inside its own box; the page itself never does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { readPage } from '../lib/control-center-files.mjs';
import { serveStatic } from '../lib/storybook-stories.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });

test('every page of the control center fits 320px: grids, tab bars and long titles stay inside it', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-reflow-');
  // A component with a long one-word name, as a real system has (segmentedPickerOption).
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const data = JSON.parse(readPage(file).match(/<script type="application\/json" id="cc-data">([\s\S]*?)<\/script>/)[1]);
  const pages = ['', ...data.components.map((c) => `#c-${c.name}`), '#tokens', '#identity', '#status'];
  const served = await serveStatic(dirname(file));   // as a team opens it: from the disk the page cannot read its own stylesheets
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-reflow-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: false }, sessionId);
    const wide = [];
    for (const hash of pages) {
      await send('Page.navigate', { url: `${served.url}/` + hash }, sessionId);
      await waitForTrue(send, sessionId, 'document.readyState === "complete"', { attempts: 200, intervalMs: 50 });
      await new Promise((res) => setTimeout(res, 600));
      // A long title, as the page would have for a component named in one long word.
      await send('Runtime.evaluate', { expression: `(() => { const h = document.querySelector('.cc-section:not([hidden]) h2, .pg-head h2'); if (h) h.textContent = 'segmentedPickerOptionWithALongName'; })()` }, sessionId);
      await new Promise((res) => setTimeout(res, 100));
      const { sw, cw } = (await send('Runtime.evaluate', { expression: '({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })', returnByValue: true }, sessionId)).result.value;
      if (sw > cw) wide.push(`${hash || 'overview'}: ${sw}px in ${cw}px`);
    }
    assert.deepEqual(wide, [], 'pages wider than the screen at 320px');
  } finally { close(); browser.kill(); await served.close(); }
});

// Found on a published guide and on Harbor (16 November 2026): on the Identity page the personality's claim was drawn
// over its own heading and its chart's labels ran into each other, its two large colour cards were colours inside a
// component, and the Status page's four cards, held to the window's width, spilled their words past their edge on a
// 1280px laptop.
test('the Personality, Visuals and Status pages at laptop widths: nothing drawn over anything, nothing past its card', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), 'cc-laptop-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const served = await serveStatic(dirname(file));   // as a team opens it: from the disk the page cannot read its own stylesheets
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-laptop-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const look = async (w, h, hash, expression) => {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, sessionId);
      await send('Page.navigate', { url: `${served.url}/` + hash }, sessionId);
      await waitForTrue(send, sessionId, 'document.readyState === "complete"', { attempts: 200, intervalMs: 50 });
      await new Promise((res) => setTimeout(res, 1200));
      return (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    };
    // Personality has a page of its own beside Visuals, once Identity (the owner's, 24 December 2026)
    const persona = await look(1600, 900, '#personality', `(() => {
      const p = document.querySelector('#personality .cc-bk-pers'); const box = (e) => e.getBoundingClientRect();
      const labs = [...p.querySelectorAll('.cc-bk-pers-l')].map((l) => [l.textContent, box(l)]), hits = [];
      for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) { const a = labs[i][1], b = labs[j][1]; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hits.push(labs[i][0] + '/' + labs[j][0]); }
      return { claimTop: box(p.querySelector('.cc-bk-pers-t')).top, headBottom: box(p.querySelector('.cc-bk-pers-h')).bottom, hits, labels: labs.length };
    })()`);
    const identity = await look(1600, 900, '#identity', `(() => {
      const cards = [...document.querySelectorAll('#identity .cc-bk-t, #identity .cc-bk-swatch')].map((c) => c.innerText).join('\\n');
      const names = cards.match(/[\\w-]+(?:\\/[\\w-]+)+/g) ?? [];
      return { names };
    })()`);
    assert.ok(persona.claimTop >= persona.headBottom, `the claim under its heading: ${JSON.stringify(persona)}`);
    assert.ok(persona.labels >= 8, 'the chart names its opposites');
    assert.deepEqual(persona.hits, [], "no two of the chart's labels on each other");
    assert.ok(!identity.names.some((n) => /^(button|badge|iconbutton)/i.test(n)), `no colour of a component as the system's: ${identity.names.join(', ')}`);
    assert.equal(new Set(identity.names).size, identity.names.length, `no colour twice: ${identity.names.join(', ')}`);
    const status = await look(1280, 720, '#status', `(() => [...document.querySelectorAll('#status .cc-health-tiles > *')].map((c) => {
      const edge = c.getBoundingClientRect().right, num = c.querySelector('.cc-health-num');
      const spill = !!num && [...num.children].some((k) => k.getBoundingClientRect().right > edge + 0.5);
      const wrap = [...c.querySelectorAll('.cc-health-done, .cc-bold-words > span')].some((b) => b.getBoundingClientRect().height > (parseFloat(getComputedStyle(b).lineHeight) || 20) * 1.5);
      return (spill ? 'spills' : '') + (wrap ? 'wraps' : '') || 'ok';
    }))()`);
    assert.ok(status.length && status.every((s) => s === 'ok'), `every Status card holds its words at 1280: ${status.join(', ')}`);
    // The Documentation page's cards, held to one row at every width, spilled Done past their edge beside the menu
    // (27 December 2026): measured as Status's are, two a row while four do not fit.
    for (const width of [1110, 1160, 1280, 1340, 1440, 1800]) {
      const docs = await look(width, 900, '#documentation', `(() => { const t = document.querySelector('#documentation .cc-cx-scores');
        return { rows: new Set([...t.children].map((c) => Math.round(c.getBoundingClientRect().top))).size, cards: t.children.length,
          spills: [...t.children].filter((c) => { const edge = c.getBoundingClientRect().right - parseFloat(getComputedStyle(c).paddingRight);
            return [...c.querySelectorAll('.cc-health-num > *, .cc-health-side > *, .cc-health-go > *')].some((k) => k.getBoundingClientRect().right > edge + 0.5); }).length }; })()`);
      assert.ok(docs.cards > 1, 'the Documentation page has its cards');
      assert.equal(docs.spills, 0, `every Documentation card holds its words at ${width}`);
      if (docs.cards === 4 && width < 1320) assert.equal(docs.rows, 2, `two a row at ${width}`);
    }
  } finally { close(); browser.kill(); await served.close(); }
});

// Found on the public example (11 December 2026): a rule for every card on every page (no boxed cards) took the
// Iconography grid's line on top and its closing line under the last row, and set each size's label at the page's edge
// rather than under the title. Each size's grid keeps both lines, and its label and first icon line up with the title.
// The label sticks as the icons scroll: it is drawn on the page's colour with its line under it, so the icons pass behind
// it, never through it (the owner's, the same day).
test('Iconography: each size\'s grid has its line on top and under its last row, its label and first icon under the title, its label solid when it sticks', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-icons-');
  const svg = (n, d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}"><path d="${d}"/></svg>\n`;
  for (const [n, names] of [[12, ['info', 'book']], [16, ['check', 'plus', 'minus', 'cross', 'search', 'copy']]]) {
    mkdirSync(join(dir, 'icons', String(n)), { recursive: true });
    for (const name of names) writeFileSync(join(dir, 'icons', String(n), `${name}.svg`), svg(n, `M1 1h${n - 2}v${n - 2}H1z`));
  }
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const served = await serveStatic(dirname(file));   // as a team opens it: from the disk the page cannot read its own stylesheets
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-icons-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 1380, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Page.navigate', { url: `${served.url}/` + '#iconography' }, sessionId);
    await waitForTrue(send, sessionId, 'document.readyState === "complete"', { attempts: 200, intervalMs: 50 });
    await new Promise((res) => setTimeout(res, 1200));
    const cards = (await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
      const title = document.querySelector('#iconography h2').getBoundingClientRect().left;
      return [...document.querySelectorAll('#iconography .cc-icon-card')].map((c) => {
        const h = c.querySelector('.pg-inspect-head'), g = c.querySelector('.cc-icon-grid'), first = g.firstElementChild;
        const gs = getComputedStyle(g), cs = getComputedStyle(c), hs = getComputedStyle(h);
        // The line on top of the grid is the grid's own or the label's, under it: either way one line, edge to edge.
        const line = (s, side) => parseFloat(s['border' + side + 'Width']) >= 1 && s['border' + side + 'Style'] !== 'none';
        return { label: h.textContent.trim(), top: line(gs, 'Top') ? Math.round(g.getBoundingClientRect().width) : line(hs, 'Bottom') && Math.abs(h.getBoundingClientRect().bottom - g.getBoundingClientRect().top) <= 1 ? Math.round(h.getBoundingClientRect().width) : 0,
          bottom: parseFloat(cs.borderBottomWidth) >= 1 && cs.borderBottomStyle !== 'none' ? Math.round(c.getBoundingClientRect().width) : 0,
          width: Math.round(c.getBoundingClientRect().width),
          labelOff: Math.round(h.getBoundingClientRect().left + parseFloat(getComputedStyle(h).paddingLeft) - title),
          firstOff: Math.round(first.getBoundingClientRect().left - title) };
      });
    })()` }, sessionId)).result.value;
    assert.equal(cards.length, 2, `a grid for each size: ${JSON.stringify(cards)}`);
    for (const c of cards) {
      assert.equal(c.top, c.width, `${c.label}: a line on top of its grid, edge to edge: ${JSON.stringify(c)}`);
      assert.equal(c.bottom, c.width, `${c.label}: a line under its last row, edge to edge: ${JSON.stringify(c)}`);
      assert.ok(Math.abs(c.labelOff) <= 1, `${c.label}: its label under the title: ${JSON.stringify(c)}`);
      assert.ok(Math.abs(c.firstOff) <= 1, `${c.label}: its first icon under the title: ${JSON.stringify(c)}`);
    }
    // Scrolled until the larger size's label sticks, with its icons part way under it: a short window, so the page scrolls.
    await send('Emulation.setDeviceMetricsOverride', { width: 1380, height: 360, deviceScaleFactor: 1, mobile: false }, sessionId);
    await new Promise((res) => setTimeout(res, 400));
    const stuck = (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: `(async () => {
      const h = [...document.querySelectorAll('#iconography .cc-icon-card .pg-inspect-head')][1], s = getComputedStyle(h), at = parseFloat(s.top);
      window.scrollTo(0, h.getBoundingClientRect().top + scrollY - at + 30);
      await new Promise((r) => setTimeout(r, 300));
      const box = h.getBoundingClientRect(), bg = s.backgroundColor, alpha = bg === 'transparent' ? 0 : Number((bg.match(/rgba?\\(([^)]*)\\)/)?.[1].split(/[ ,\\/]+/).filter(Boolean)[3]) ?? 1);
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return { stuck: Math.abs(box.top - at) <= 1, alpha, line: parseFloat(s.borderBottomWidth) >= 1 && s.borderBottomStyle !== 'none', onTop: !!hit && h.contains(hit), bg };
    })()` }, sessionId)).result.value;
    assert.ok(stuck.stuck, `the label sticks: ${JSON.stringify(stuck)}`);
    assert.equal(stuck.alpha, 1, `the stuck label on the page's colour, the icons never through it: ${JSON.stringify(stuck)}`);
    assert.ok(stuck.line && stuck.onTop, `the stuck label over the icons, its line under it: ${JSON.stringify(stuck)}`);
  } finally { close(); browser.kill(); await served.close(); }
});
