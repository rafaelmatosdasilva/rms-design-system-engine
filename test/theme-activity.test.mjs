// What happens to brands and themes, on Activity: a theme kept as a stylesheet from its commits, and one made or changed
// on the Themes page from what the page keeps. Each says the theme and its brand, who did it, and the value before and
// after, in the table and in the timeline, and is found by the Brand filter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('every change to a brand or a theme is on Activity, with its theme, its brand and who made it', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'theme-activity-'), at = join(dir, 'ds-config.json');
  const git = (args, env = {}) => { const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, ...env } }); assert.equal(r.status, 0, r.stderr); };
  const commit = (day, who) => { const when = `${day}T10:00:00Z`; git(['add', '-A']); git(['commit', '-q', '-m', `work of ${day}`, `--author=${who} <x@example.com>`], { GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when, GIT_COMMITTER_NAME: who }); };
  const theme = (name, light, above) => writeFileSync(join(dir, `${name}.css`), `${above ? `/* extends: ${above} */\n` : ''}:root {\n  --button-background: ${light};\n}\n[data-theme="dark"] {\n  --button-background: #93c5fd;\n}\n`);
  const lists = (...names) => writeFileSync(at, JSON.stringify({ ...JSON.parse(readFileSync(at, 'utf8')), brands: { css: names.map((n) => `${n}.css`) } }));
  git(['init', '-q']); git(['config', 'user.name', 'Quokka']); git(['config', 'user.email', 'quokka@example.com']); git(['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(dir, '.gitignore'), '.design-system-engine-out\n');
  commit('2026-03-01', 'Quokka');
  theme('Harbor', '#5b3df5'); lists('Harbor'); commit('2026-03-02', 'Wombat');
  theme('Summer', '#c2410c', 'harbor'); theme('Fall', '#1f3a8a', 'harbor'); theme('Reef', '#0f766e'); lists('Harbor', 'Summer', 'Fall', 'Reef'); commit('2026-03-03', 'Wombat');
  theme('Summer', '#d9480f', 'harbor'); commit('2026-03-04', 'Numbat');
  renameSync(join(dir, 'Fall.css'), join(dir, 'Winter.css')); lists('Harbor', 'Summer', 'Winter', 'Reef'); commit('2026-03-05', 'Wombat');
  const engine = (...a) => { const env = { ...process.env, NO_COLOR: '1' }; for (const k of ['CI', 'GITHUB_ACTIONS', 'GITLAB_CI']) delete env[k]; const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...a], { cwd: dir, encoding: 'utf8', env }); assert.equal(r.status, 0, r.stdout + r.stderr); };
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), on = join(dirname(page), 'on.html'), off = 'id="cc-theme-editor-data">{"enabled":false,';
  const build = () => { engine('--brands-css'); engine('--control-center', '--quick', '--no-a11y-bake'); const html = readFileSync(page, 'utf8'); assert.ok(html.includes(off)); writeFileSync(on, html.replace(off, () => off.replace('false', 'true'))); };
  build();
  // One gone from the project after a build that knew it: said by the commit that took its file out.
  rmSync(join(dir, 'Reef.css')); lists('Harbor', 'Summer', 'Winter'); commit('2026-03-06', 'Numbat'); build();
  const c = await launchChrome(chromePath);
  try {
    const { send, on: when, close } = await connectCDP(c.wsUrl);
    const errors = []; when('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${on}#history`);
    await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false }, sessionId);   // every column shown
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
    const until = async (expr) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
    const rows = `[...document.querySelectorAll('#history tr[data-log-n]')].filter((r) => r.offsetWidth && / Themes /.test(r.innerText.replace(/\\s+/g, ' '))).map((r) => r.innerText.replace(/\\s+/g, ' ').trim().replace(/^.*? Themes /, ''))`;
    const coded = ['Removed Reef Numbat', 'Renamed Harbor · Winter Wombat', 'Updated Harbor · Summer --button-background Numbat', 'Created Harbor · Fall --button-background Wombat', 'Created Reef --button-background Wombat', 'Created Harbor · Summer --button-background Wombat', 'Created Harbor --button-background Wombat'];
    await until(`${rows}.length > 0`);
    assert.deepEqual((await run(rows)).slice().sort(), coded.slice().sort(), 'from the commits of each stylesheet');
    // The Brand filter keeps a theme with its brand, and one the system has no more under the brand it was.
    const brand = async (key) => { await run(`document.querySelector('#history [data-pb-in="${key}"]').click()`); };
    await brand('reef'); assert.deepEqual((await run(rows)).slice().sort(), ['Created Reef --button-background Wombat', 'Removed Reef Numbat']);
    await brand('harbor'); assert.equal((await run(rows)).length, 5);
    await run(`document.querySelector('#history [data-tl-view="timeline"]').click()`);
    const lanes = `[...document.querySelectorAll('#history .tl-row')].map((r) => r.getAttribute('aria-label'))`;
    await until(`document.querySelectorAll('#history .tl-row, #history .tl-empty').length > 0`);
    assert.ok((await run(lanes)).every((n) => /^Harbor/.test(n)), 'the timeline follows the Brand filter');
    await run(`document.querySelector('#history [data-tl-view]:not([data-tl-view="timeline"])').click()`); await brand('all');

    // Made, changed, renamed and deleted on the page: each drawn on Activity as it happens, by the person of this computer.
    await run(`window.showDirectoryPicker = undefined`);
    const tint = (hex) => run(`(() => { const h = document.getElementById('ts-primary-hex'); h.value = '${hex}'; ['input', 'change'].forEach((k) => h.dispatchEvent(new Event(k, { bubbles: true }))); })()`);
    const save = async () => { await until(`!document.querySelector('[data-ts="create"]').disabled`); await run(`document.querySelector('[data-ts="create"]').click()`); };
    const opened = `(() => { const n = document.getElementById('ts-name'); return !!n && n.offsetWidth > 0; })()`;
    const said = `window.CC.themes.log().map((e) => [e.name, e.change || 'updated', e.by, e.from || ''].join('|'))`;
    await run(`window.CC.themes.make('scratch', document.body)`); await until(opened);
    await run(`(() => { const n = document.getElementById('ts-name'); n.value = 'Dune'; n.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await tint('#0a7d55'); await save(); await until(`window.CC.themes.saved().length === 1`);
    const id = await run(`window.CC.themes.saved()[0].id`);
    await run(`window.CC.themes.edit('${id}', document.body)`); await until(opened); await tint('#0b5fa5'); await save(); await until(`${said}.length === 2`);
    await run(`window.CC.themes.rename('${id}', 'Mesa')`);
    assert.deepEqual(await run(said), ['Mesa|added|Quokka|', 'Mesa|updated|Quokka|', 'Mesa|renamed|Quokka|Dune']);
    const moved = await run(`window.CC.themes.log()[1].items.filter((x) => x.mode === 'Light')`);
    assert.ok(moved.some((x) => x.from === '#0a7d55' && x.to === '#0b5fa5'), JSON.stringify(moved));
    await run(`window.CC.themes.change({ key: 'harbor', name: 'Harbor' }, document.body)`); await until(opened); await tint('#c81e5a'); await save(); await until(`${said}.length === 4`);
    const own = await run(`window.CC.themes.saved().find((x) => x.of != null).id`);
    const mine = async () => (await run(rows)).filter((r) => / Quokka$/.test(r)).map((r) => r.replace(/ --.*(?= Quokka)/, ''));
    await until(`${rows}.some((r) => /^Updated Harbor .*Quokka$/.test(r))`);
    assert.deepEqual((await mine()).sort(), ['Created Mesa Quokka', 'Renamed Mesa Quokka', 'Updated Harbor · Standard Quokka', 'Updated Mesa Quokka']);
    // One token edited by itself: a row of its own that says the token, the theme and the mode, with the value before and after.
    await run(`window.CC.themes.edit('${id}', document.body)`); await until(opened);
    const field = `document.querySelector('[data-tok="--button-background"][data-mode="light"][data-kind="colour"]')`;
    await run(`document.querySelector('[data-te-view="all"]').click()`); await until(`!!document.querySelector('.cc-te-tg') || !!${field}`);
    if (!await run(`!!${field}`)) await run(`[...document.querySelectorAll('.cc-te-tg')].find((x) => /^button$/i.test(x.dataset.g)).click()`);
    await until(`!!${field}`); await run(`(() => { const f = ${field}; f.value = '#aa3311'; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await save(); await until(`${said}.length === 5`);
    const one = await run(`window.CC.themes.log().filter((e) => e.name === 'Mesa').pop()`);
    assert.deepEqual(one.items.filter((x) => x.mode === 'Light'), [{ name: '--button-background', mode: 'Light', change: 'changed', from: one.items[0].from, to: '#aa3311' }]);
    assert.match(one.items[0].from, /^(#|--)/); await until(`${rows}.filter((r) => /^Updated Mesa --button-background Quokka$/.test(r)).length > 0`);
    // Gone, and put back: what was undone never happened.
    await run(`(() => { window.KEPT = window.CC.themes.saved().find((x) => x.id === '${id}'); window.CC.themes.remove('${id}'); })()`);
    await until(`${rows}.includes('Removed Mesa Quokka')`);
    await run(`window.CC.themes.putBack(window.KEPT, 0)`); await until(`!${rows}.includes('Removed Mesa Quokka')`);
    await run(`window.CC.themes.remove('${own}')`); await until(`${rows}.includes('Discarded Harbor · Standard Quokka')`);
    await brand('harbor'); assert.ok((await run(rows)).includes('Discarded Harbor · Standard Quokka')); assert.ok(!(await run(rows)).some((r) => /Mesa/.test(r)));
    await brand('all');
    // A row opens what changed, each value with the one before.
    await run(`[...document.querySelectorAll('#history tr[data-log-n]')].find((r) => /Harbor · Summer/.test(r.innerText) && /Updated/.test(r.innerText)).click()`);
    assert.match(await until(`(([...document.querySelectorAll('[role="dialog"]')].find((x) => x.offsetWidth) || {}).innerText || '').replace(/\\s+/g, ' ')`), /Harbor · Summer theme.*#c2410c → #d9480f/);
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});
