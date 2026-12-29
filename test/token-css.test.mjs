// token-css.mjs - the stylesheets that declare the tokens are there, or the run says so. A hosted file the engine
// wrote itself is taken again from the addresses the setup kept; one a person named stops the run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { missingThemeCss, hostedSources, modeNames, checkHosted, retakeHosted, themeCssOnRun, HOSTED_FILE } from '../lib/token-css.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname } from 'node:path';
import { tempDir } from './helpers.mjs';

// The build runs in a process of its own, its paths passed as arguments and never written into the code it runs.
const RUN_BUILD = 'const [u, d, c, o] = process.argv.slice(1); import(u).then((m) => m.generateControlCenter(d, JSON.parse(c), JSON.parse(o)))';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

const HOSTED = 'https://files.acme.test/kit/light_desktop.css';
const css = (name, value) => `:root { --acme-accent-color: ${value}; --acme-gap-m: 8px; } /* ${name} */`;
// A host that answers for the modes it has; anything else is a 404.
const fakeHost = (has = { light_desktop: '#0037fa', dark_desktop: '#99b0ff', light_phone: '#0037fa' }) => {
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    const m = /\/([\w-]+)\.css$/.exec(String(url));
    const body = m && has[m[1]];
    return body
      ? { ok: true, status: 200, text: async () => css(m[1], body) }
      : { ok: false, status: 404, text: async () => 'not found' };
  };
  return { asked, fetchImpl };
};
const project = (cfg, files = {}) => {
  const d = tempDir('tokencss-');
  writeFileSync(join(d, 'ds-config.json'), JSON.stringify(cfg, null, 2));
  for (const [p, body] of Object.entries(files)) { mkdirSync(join(d, p, '..'), { recursive: true }); writeFileSync(join(d, p), body); }
  return d;
};

test('a token stylesheet the setup named and is not on disk is the one reported; a URL there is never missing', () => {
  const d = project({}, { 'src/styles/main.scss': '@use "x";' });
  const cfg = { paths: { themeCSS: ['src/styles/main.scss', HOSTED_FILE, 'https://files.acme.test/tokens.css'] } };
  assert.deepEqual(missingThemeCss(d, cfg), [HOSTED_FILE]);
  writeFileSync(join(d, 'ds-config.json'), '{}');
  assert.deepEqual(missingThemeCss(d, { paths: {} }), [], 'a setup that names none asks for none');
});

test('where the hosted file came from: what the setup kept, else what the code loads; an address built as it runs is not one', () => {
  const d = project({});
  assert.deepEqual(hostedSources(d, { paths: { themeCSSFrom: [HOSTED] } }), [HOSTED], 'what the setup kept');
  assert.deepEqual(hostedSources(d, {}, { hints: [HOSTED, 'https://files.acme.test/kit/${theme}_desktop.css'] }), [HOSTED], 'a template is not an address the engine can ask for');
  assert.deepEqual(hostedSources(d, {}), [], 'nothing kept and nothing in the code: nothing to ask');
});

test('taken again: the addresses kept, plus the same address in every mode the system has', async () => {
  const d = project({}, { 'src/styles/figma-vars.snapshot.json': JSON.stringify({ modeVariants: { Theme: { modes: [{ snapshotKey: 'light' }, { snapshotKey: 'dark' }] }, Breakpoint: { modes: [{ snapshotKey: 'desktop' }, { snapshotKey: 'phone' }] } } }) });
  const cfg = { paths: { themeCSSFrom: [HOSTED], snapshotVars: 'src/styles/figma-vars.snapshot.json' } };
  assert.deepEqual(modeNames(d, cfg), ['light', 'dark', 'desktop', 'phone']);
  const h = fakeHost();
  const r = await retakeHosted(d, cfg, { fetchImpl: h.fetchImpl });
  assert.equal(r.ok, true, r.line);
  assert.equal(r.took, 3, 'the one named and the two other modes that answer');
  assert.match(r.line, /taken again from https:\/\/files\.acme\.test/);
  const written = readFileSync(join(d, HOSTED_FILE), 'utf8');
  assert.match(written, /--acme-accent-color/, 'the tokens are in the file');
  assert.ok(h.asked.some((u) => u.endsWith('dark_desktop.css')) && h.asked.some((u) => u.endsWith('light_phone.css')), 'every mode asked for');
});

test('nothing says where it came from: nothing is written, and the line asks for the address once', async () => {
  const d = project({});
  const r = await retakeHosted(d, {}, { fetchImpl: fakeHost().fetchImpl });
  assert.equal(r.ok, false);
  assert.match(r.line, /Nothing says where .* was taken from/);
  assert.match(r.line, /--refresh-token-css/);
  assert.equal(existsSync(join(d, HOSTED_FILE)), false);
});

test('a hosted file gone is taken again and the run carries on', async () => {
  const d = project({}, { 'src/styles/figma-vars.snapshot.json': '{}' });
  const cfg = { paths: { themeCSS: [HOSTED_FILE], themeCSSFrom: [HOSTED], snapshotVars: 'src/styles/figma-vars.snapshot.json' } };
  const t = await themeCssOnRun(d, cfg, { fetchImpl: fakeHost().fetchImpl });
  assert.equal(t.stop, false, t.lines.join('\n'));
  assert.match(t.lines.join('\n'), /taken again/);
  assert.equal(missingThemeCss(d, cfg).length, 0, 'the file is back');
});

test('a hosted file gone that cannot be taken again stops the run, and so does a file a person named', async () => {
  const d = project({});
  const cannot = await themeCssOnRun(d, { paths: { themeCSS: [HOSTED_FILE] } }, { fetchImpl: fakeHost().fetchImpl });
  assert.equal(cannot.stop, true);
  assert.match(cannot.lines.join('\n'), /❌ The design tokens are read from/);
  assert.match(cannot.lines.join('\n'), /NEXT: tell the person which file is missing/);

  const theirs = await themeCssOnRun(d, { paths: { themeCSS: ['src/tokens.css'] } }, { fetchImpl: fakeHost().fetchImpl });
  assert.equal(theirs.stop, true);
  assert.match(theirs.lines.join('\n'), /src\/tokens\.css/);
  assert.ok(!theirs.lines.join('\n').includes('taken again'), 'a file the engine did not write is never fetched');
});

test('a run that reads nothing over the network says what is missing and stops, never takes it', async () => {
  const d = project({});
  let asked = 0;
  const t = await themeCssOnRun(d, { paths: { themeCSS: [HOSTED_FILE], themeCSSFrom: [HOSTED] } }, { offline: true, fetchImpl: async () => { asked++; return { ok: false, status: 404, text: async () => '' }; } });
  assert.equal(t.stop, true);
  assert.equal(asked, 0, 'offline asks the network for nothing');
  assert.match(t.lines.join('\n'), /reads nothing over the network/);
});

test('every stylesheet the file is built from is there, with nothing on disk to start from', async () => {
  const d = project({});
  const h = fakeHost({ light_desktop: '#0037fa' });
  const r = await retakeHosted(d, { paths: { themeCSSFrom: [HOSTED] } }, { fetchImpl: h.fetchImpl });
  assert.equal(r.ok, true, r.line);
  assert.match(r.line, /1 stylesheet\(s\)/);
  assert.match(readFileSync(join(d, HOSTED_FILE), 'utf8'), /--acme-gap-m/);
});

test('a system that builds its tokens from Figma is never stopped for the file they go into', async () => {
  const d = project({});
  const cfg = { build: true, paths: { themeCSS: ['src/styles/tokens.css'] } };
  assert.deepEqual(missingThemeCss(d, cfg), ['src/styles/tokens.css'], 'the file is not there yet');
  const t = await themeCssOnRun(d, cfg, { fetchImpl: fakeHost().fetchImpl });
  assert.deepEqual(t, { lines: [], stop: false }, 'the gate for that file lists the tokens to write into it');
});

test('the control center is never built without the tokens it bakes into the page', async () => {
  // What happened to a real team: the stylesheet that declares the tokens was gone, and the build read it as an empty
  // string. The page came out with no font, no spacing and no colour of the system - broken-looking, and silent.
  const d = project({});
  const cfg = { paths: { themeCSS: [HOSTED_FILE] } };
  const cc = await import('../lib/control-center-gen.mjs');
  const engine = join(ENGINE, 'lib', 'control-center-gen.mjs');
  // Run it in a process of its own, since a build with nothing to measure against stops the run.
  const r = spawnSync(process.execPath, ['-e', RUN_BUILD, pathToFileURL(engine).href, d, JSON.stringify(cfg), JSON.stringify({ partsOnly: true })], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /❌ The design tokens are read from/);
  assert.match(r.stderr, /NEXT: tell the person which file is missing/);
  assert.ok(typeof cc.generateControlCenter === 'function');
});

// Every scan asks for the published stylesheets again: what a system changes after setup is never read from an old copy.
const KIT = { paths: { themeCSS: [HOSTED_FILE], themeCSSFrom: [HOSTED] } }, read = (d, f = HOSTED_FILE) => readFileSync(join(d, f), 'utf8'), KEPT = HOSTED_FILE.replace('.css', '.snapshot.json');
const THREE = { light_desktop: '#0037fa', dark_desktop: '#99b0ff', light_phone: '#0037fa' };
const taken = async () => { const d = project(KIT); await retakeHosted(d, KIT, { fetchImpl: fakeHost(THREE).fetchImpl }); return d; };

test('a scan finds nothing new: nothing is said and nothing is written', async () => {
  const d = await taken(), was = [read(d), read(d, KEPT)];
  assert.deepEqual((await themeCssOnRun(d, KIT, { fetchImpl: fakeHost(THREE).fetchImpl })).lines, []); assert.deepEqual([read(d), read(d, KEPT)], was);
  assert.equal(await checkHosted(d, KIT, { fetchImpl: async () => { throw new Error('no network'); } }), null);
  assert.equal(await checkHosted(d, KIT, { fetchImpl: async () => ({ ok: true, status: 200, text: async () => '<html style="--a: 1">Sign in</html>' }) }), null, 'a login page is no stylesheet'); assert.deepEqual([read(d), read(d, KEPT)], was);
});
test('a token changed where it is published is taken at the next scan, and named; so is a mode added', async () => {
  const d = await taken(), t = await themeCssOnRun(d, KIT, { fetchImpl: fakeHost({ ...THREE, dark_desktop: '#112233' }).fetchImpl });
  assert.match(t.lines[0], /changed, and .* has them now: 1 token \(--acme-accent-color\)\.$/); assert.match(read(d), /#112233/); assert.match(read(d, KEPT), /#112233/);
  const m = await checkHosted(d, KIT, { fetchImpl: fakeHost({ ...THREE, dark_desktop: '#112233', dark_phone: '#445566' }).fetchImpl });
  assert.match(m.line, /1 token .* and a new stylesheet \(dark_phone\.css\)/); assert.match(read(d), /#445566/);
});
// A system that changes how it publishes is followed by itself: the files published now are found, read and taken.
const EIGHT = Object.fromEntries(['light', 'dark'].flatMap((c) => ['desktop', 'laptop', 'tablet', 'phone'].map((z) => [`${c}_${z}`, [c, z]])));
const PAD = { desktop: 16, laptop: 14, tablet: 12, phone: 8 }, sheetOf = (c, z) => `:root {\n  --bg: ${c === 'dark' ? '#000' : '#fff'};\n  --pad: ${PAD[z]}px;\n  --gap: ${PAD[z] / 2}px;\n}\n`;
const host = (files) => async (url) => { const n = /\/([\w-]+)\.css$/.exec(String(url))?.[1]; return Object.hasOwn(files, n) ? { ok: true, status: 200, text: async () => files[n] } : { ok: false, status: 404, text: async () => 'not found' }; };
const eight = async (files = {}) => { const d = project(KIT, files); await retakeHosted(d, KIT, { fetchImpl: host(Object.fromEntries(Object.entries(EIGHT).map(([n, [c, z]]) => [n, sheetOf(c, z)]))) }); assert.equal(JSON.parse(read(d, KEPT)).files.length, 8); return d; };
const cfgOf = (d) => JSON.parse(read(d, 'ds-config.json')), blocks = (d) => read(d).replace(/^\/\*[\s\S]*?\*\/\n/, ''), quiet = async (d, files) => assert.equal(await checkHosted(d, cfgOf(d), { fetchImpl: host(files) }), null, 'the next scan has nothing to say');

test('eight stylesheets that are now two: the two are found and taken, and the modes no file has are said', async () => {
  const d = await eight(), two = { light: sheetOf('light', 'desktop'), dark: sheetOf('dark', 'desktop') }, r = await checkHosted(d, KIT_OF(), { fetchImpl: host(two) });
  assert.match(r.line, /published another way now.*2 stylesheets \(light\.css, dark\.css\) where there were 8.*No file has these modes any more: laptop, tablet, phone\./);
  assert.deepEqual(cfgOf(d).paths.themeCSSFrom.map((u) => u.split('/').pop()), ['light.css', 'dark.css'], 'the addresses are kept in the setup'); assert.doesNotMatch(blocks(d), /data-size/); await quiet(d, two);
  // The other six come back (a publish halfway through): every mode is there again.
  const e = await eight(), some = Object.fromEntries(Object.entries(EIGHT).map(([n, [c, z]]) => [n, sheetOf(c, z)])), was = blocks(e);
  await checkHosted(e, KIT_OF(), { fetchImpl: host({ light_desktop: some.light_desktop, dark_desktop: some.dark_desktop }) }); assert.notEqual(blocks(e), was); await checkHosted(e, KIT_OF(), { fetchImpl: host(some) }); assert.equal(blocks(e), was);
});
const KIT_OF = () => structuredClone(KIT);
const inside = (c, order) => `:root {\n  --bg: ${c === 'dark' ? '#000' : '#fff'};\n  --pad: ${PAD[order[0]]}px;\n  --gap: ${PAD[order[0]] / 2}px;\n}\n${order.slice(1).map((z) => `@media (${order[0] === 'phone' ? 'min' : 'max'}-width: ${{ phone: 480, tablet: 768, laptop: 1024, desktop: 1440 }[z]}px) {\n  :root {\n    --pad: ${PAD[z]}px;\n    --gap: ${PAD[z] / 2}px;\n  }\n}\n`).join('')}`;
test('two with every size inside them: each width is told by the values it had, from the largest down or the smallest up', async () => {
  for (const order of [['desktop', 'laptop', 'tablet', 'phone'], ['phone', 'tablet', 'laptop', 'desktop']]) {
    const d = await eight(), was = blocks(d), two = { light: inside('light', order), dark: inside('dark', order) }, r = await checkHosted(d, KIT_OF(), { fetchImpl: host(two) });
    assert.match(r.line, /Every value is the same\./, r.line); assert.doesNotMatch(r.line, /No file has/); assert.deepEqual(new Set(blocks(d).split('\n}\n')), new Set(was.split('\n}\n'))); await quiet(d, two);
    // A value changed inside one of them later is named, and the widths keep their sizes.
    const s = await checkHosted(d, cfgOf(d), { fetchImpl: host({ ...two, light: two.light.replace('pad: 8px', 'pad: 9px'), dark: two.dark.replace('pad: 8px', 'pad: 9px') }) }); assert.match(s.line, /has them now: 1 token \(--pad\)/); assert.match(blocks(d), /data-size="phone"\] \{\n {2}--pad: 9px;/);
  }
});
test('a width whose values changed on the way is the one size nobody else is', async () => {
  const d = await eight(), order = ['desktop', 'laptop', 'tablet', 'phone'], now = (c) => inside(c, order).replace('pad: 8px', 'pad: 7px').replace('gap: 4px', 'gap: 3px'), r = await checkHosted(d, KIT_OF(), { fetchImpl: host({ light: now('light'), dark: now('dark') }) });
  assert.match(r.line, /Changed: 2 tokens \(--gap, --pad\)/); assert.match(blocks(d), /data-size="phone"\] \{\n {2}--pad: 7px;\n {2}--gap: 3px;/);
});
test('one file for everything, and names only the code knows: found and taken all the same', async () => {
  const d = await eight({ 'src/theme.js': 'const all = ["acme-day", "acme-night"];\nlink.href = `https://files.acme.test/v2/${name}.css`;\nconst other = "https://files.acme.test/v2/print.css";\n' }), two = { 'acme-day': sheetOf('light', 'desktop'), 'acme-night': sheetOf('dark', 'desktop'), print: ':root { --page: 1; }' };
  const r = await checkHosted(d, KIT_OF(), { fetchImpl: host(two) }); assert.match(r.line, /2 stylesheets \(acme-day\.css, acme-night\.css\)/, 'a sheet with none of its tokens is left out');
  const e = await eight({ 'src/theme.js': 'link.href = "https://files.acme.test/kit/tokens.css"' }), one = { tokens: `${sheetOf('light', 'desktop')}[data-theme="dark"] {\n  --bg: #000;\n}\n` };
  const o = await checkHosted(e, KIT_OF(), { fetchImpl: host(one) }); assert.match(o.line, /1 stylesheet \(tokens\.css\) where there were 8/); assert.match(blocks(e), /:root\[data-theme="dark"\] \{\n {2}--bg: #000;/); await quiet(e, one);
});
test('nothing answers anywhere: the last copy stays, and that is said', async () => {
  const d = await eight(), was = [read(d), read(d, KEPT)], r = await checkHosted(d, KIT_OF(), { fetchImpl: host({}) }); assert.match(r.line, /nothing answers in their place/); assert.deepEqual([read(d), read(d, KEPT)], was);
});
test('a copy from before the stylesheets were kept gets them at the next scan, and a width nothing tells is said', async () => {
  const d = await taken(); const { rmSync } = await import('node:fs'); rmSync(join(d, KEPT));
  assert.equal(await checkHosted(d, KIT, { fetchImpl: fakeHost(THREE).fetchImpl }), null); assert.equal(JSON.parse(read(d, KEPT)).files.length, 3);
  const r = await retakeHosted(d, KIT, { fetchImpl: host({ light_desktop: ':root { --a: 1px; }\n@media (max-width: 600px) { :root { --a: 2px; } }' }) }); assert.match(r.line, /Nothing says which size these are.*@media \(max-width: 600px\)/);
});
